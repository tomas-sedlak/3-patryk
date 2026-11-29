import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { createSession, ensureTicket } from "@/lib/auth";
import { consumeEmailSignInToken, hashEmailSignInToken, isOrganizerEmail, parsePendingRegistration, signInDestination, validEmailSignInToken } from "@/lib/email-signin";

export async function POST(req: Request) {
  let token: unknown;
  try {
    const text = await req.text();
    if (text.length > 1024) return NextResponse.json({ error: "This sign-in link is invalid." }, { status: 400 });
    token = (JSON.parse(text) as { token?: unknown })?.token;
  } catch {
    return NextResponse.json({ error: "This sign-in link is invalid." }, { status: 400 });
  }
  if (!validEmailSignInToken(token)) return NextResponse.json({ error: "This sign-in link is invalid." }, { status: 400 });
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32 || !process.env.TICKET_JWT_SECRET || process.env.TICKET_JWT_SECRET.length < 32) {
    return NextResponse.json({ error: "Sign-in is temporarily unavailable. Please contact the event organizer." }, { status: 503 });
  }
  try {
    const tokenHash = await hashEmailSignInToken(token);
    const record = await consumeEmailSignInToken(prisma.emailSignInToken, tokenHash, Date.now());
    if (!record) return NextResponse.json({ error: "This sign-in link has expired or has already been used. Request a new link." }, { status: 400 });
    let user = await prisma.user.findUnique({ where: { email: record.email } });
    const profile = parsePendingRegistration(record.pendingProfile);
    const organizer = isOrganizerEmail(record.email, process.env.ORGANIZER_EMAILS);
    if (!user) {
      if (!profile) return NextResponse.json({ error: "Register with your name and email to request a new sign-in link." }, { status: 400 });
      user = await prisma.user.upsert({
        where: { email: record.email },
        create: { email: record.email, name: profile.name, role: organizer ? "organizer" : profile.isInternational ? "guest" : "attendee", isInternational: profile.isInternational, interests: JSON.stringify(profile.interests), locale: profile.locale },
        // Concurrent verified requests must not overwrite existing roles/profile data.
        update: {},
      });
    }
    if (organizer && user.role !== "organizer") user = await prisma.user.update({ where: { id: user.id }, data: { role: "organizer" } });
    if (["attendee", "guest", "speaker"].includes(user.role)) await ensureTicket(user.id);
    await createSession(user.id);
    return NextResponse.json({ ok: true, redirect: signInDestination(user.role) });
  } catch {
    return NextResponse.json({ error: "We could not complete sign-in. Please request a new link and try again." }, { status: 503 });
  }
}
