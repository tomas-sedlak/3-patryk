import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { cloudflareEmailConfig, sendSignInEmail } from "@/lib/cloudflare-email";
import { getCloudflareEnv } from "@/lib/cloudflare-env";
import { createEmailSignInToken, emailSignInCooldownMs, emailSignInHourlyLimit, emailSignInLifetimeMs, emailVerificationUrl, hashEmailSignInToken, validateEmailSignInRequest } from "@/lib/email-signin";

export async function POST(req: Request) {
  let body: unknown;
  try {
    const text = await req.text();
    if (text.length > 8192) return NextResponse.json({ error: "The sign-in request is too large." }, { status: 400 });
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "Enter a valid sign-in request." }, { status: 400 });
  }
  const parsed = validateEmailSignInRequest(body);
  if (parsed.error !== undefined) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const workerEnv = await getCloudflareEnv();
  const config = cloudflareEmailConfig({
    ...process.env,
    APP_URL: workerEnv?.APP_URL ?? process.env.APP_URL,
    CLOUDFLARE_EMAIL_FROM: workerEnv?.CLOUDFLARE_EMAIL_FROM ?? process.env.CLOUDFLARE_EMAIL_FROM,
  }, workerEnv?.EMAIL);
  if (!config) return NextResponse.json({ error: "Email sign-in is not configured yet. Please contact the event organizer." }, { status: 503 });
  const accepted = () => NextResponse.json({ ok: true, message: "Check your email for a sign-in link. If you have just requested one, wait a minute before trying again." }, { status: 202 });
  const { email, profile } = parsed.value;
  const now = Date.now();
  const token = createEmailSignInToken();
  const tokenHash = await hashEmailSignInToken(token);
  const pendingProfile = profile ? JSON.stringify(profile) : null;
  try {
    // One statement makes throttling durable and race-safe without a D1 transaction.
    const inserted = await prisma.$executeRaw`
      INSERT INTO "EmailSignInToken" ("tokenHash", "email", "pendingProfile", "expiresAt", "createdAt")
      SELECT ${tokenHash}, ${email}, ${pendingProfile}, ${now + emailSignInLifetimeMs}, ${now}
      WHERE NOT EXISTS (
        SELECT 1 FROM "EmailSignInToken" WHERE "email" = ${email} AND "createdAt" > ${now - emailSignInCooldownMs}
      ) AND (
        SELECT COUNT(*) FROM "EmailSignInToken" WHERE "email" = ${email} AND "createdAt" > ${now - 60 * 60 * 1000}
      ) < ${emailSignInHourlyLimit}
    `;
    if (inserted !== 1) return accepted();
    try {
      await sendSignInEmail(config, email, emailVerificationUrl(config.appOrigin, token));
    } catch {
      // Retain the request for throttling, but invalidate a failed delivery's token.
      await prisma.emailSignInToken.updateMany({ where: { tokenHash }, data: { expiresAt: now } });
      return NextResponse.json({ error: "We could not send the sign-in email. Please try again later." }, { status: 503 });
    }
    await prisma.emailSignInToken.deleteMany({ where: { createdAt: { lt: now - 24 * 60 * 60 * 1000 } } });
    return accepted();
  } catch {
    return NextResponse.json({ error: "Email sign-in is temporarily unavailable. Please try again later." }, { status: 503 });
  }
}
