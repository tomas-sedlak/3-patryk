import { canonicalAppOrigin, normalizeEmail } from "./email-signin";
import type { EmailBinding } from "./cloudflare-env";

export type CloudflareEmailConfig = { from: string; appOrigin: string } & (
  | { binding: EmailBinding; accountId?: never; token?: never }
  | { binding?: never; accountId: string; token: string }
);

export function cloudflareEmailConfig(env: Record<string, string | undefined>, binding?: EmailBinding): CloudflareEmailConfig | null {
  const accountId = env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const token = (env.CLOUDFLARE_EMAIL_API_TOKEN || env.CLOUDFLARE_API_TOKEN)?.trim();
  const from = normalizeEmail(env.CLOUDFLARE_EMAIL_FROM);
  const appOrigin = canonicalAppOrigin(env.APP_URL);
  if (!from || !appOrigin) return null;
  if (binding && typeof binding.send === "function") return { from, appOrigin, binding };
  if (!accountId || !/^[a-f0-9]{32}$/i.test(accountId) || !token || /\s/.test(token)) return null;
  return { accountId, token, from, appOrigin };
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

export async function sendSignInEmail(config: CloudflareEmailConfig, email: string, verificationUrl: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  const recipient = normalizeEmail(email);
  const url = new URL(verificationUrl);
  if (!recipient || url.origin !== config.appOrigin || url.pathname !== "/auth/verify" || !url.hash || url.search) throw new Error("Unable to send the sign-in email.");
  const text = `Sign in to Daypath\n\nOpen this link and select Continue to sign in:\n${verificationUrl}\n\nThis link expires in 15 minutes and can be used once. If you did not request it, you can ignore this email.`;
  const html = `<h1>Sign in to Daypath</h1><p>Select the link below, then Continue to sign in.</p><p><a href="${escapeHtml(verificationUrl)}">Sign in to Daypath</a></p><p>This link expires in 15 minutes and can be used once. If you did not request it, you can ignore this email.</p>`;
  const message = { from: config.from, to: recipient, subject: "Your Daypath sign-in link", html, text };
  try {
    if (config.binding) {
      const result = await config.binding.send(message);
      if (typeof result?.messageId !== "string" || !result.messageId.trim()) throw new Error("Email was not accepted.");
      return;
    }
    const response = await fetchImpl(`https://api.cloudflare.com/client/v4/accounts/${config.accountId}/email/sending/send`, {
      method: "POST", headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(message), signal: AbortSignal.timeout(10_000),
    });
    const payload: unknown = await response.json();
    const body = payload as { success?: unknown; errors?: unknown; result?: { message_id?: unknown; delivered?: unknown; queued?: unknown; permanent_bounces?: unknown; suppressed_recipients?: unknown } } | null;
    const result = body?.result;
    const includesRecipient = (addresses: unknown) => Array.isArray(addresses) && addresses.some((address) => normalizeEmail(address) === recipient);
    if (!response.ok || body?.success !== true || (Array.isArray(body.errors) && body.errors.length > 0) || typeof result?.message_id !== "string" || !result.message_id ||
      !(includesRecipient(result.delivered) || includesRecipient(result.queued)) || includesRecipient(result.permanent_bounces) || includesRecipient(result.suppressed_recipients)) throw new Error("Email was not accepted.");
  } catch {
    // Do not include provider errors, credentials or a raw sign-in URL in diagnostics.
    throw new Error("Unable to send the sign-in email. Please try again later.");
  }
}
