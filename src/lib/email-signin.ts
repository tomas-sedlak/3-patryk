export const emailSignInLifetimeMs = 15 * 60 * 1000;
export const emailSignInCooldownMs = 60 * 1000;
export const emailSignInHourlyLimit = 5;

export type PendingRegistration = { name: string; isInternational: boolean; interests: string[]; locale: string };
export type EmailSignInRequest = { email: string; profile: PendingRegistration | null };

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) ? email : null;
}

export function validateEmailSignInRequest(input: unknown): { value: EmailSignInRequest; error?: never } | { error: string; value?: never } {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { error: "Enter your email address." };
  const body = input as Record<string, unknown>;
  if ("demoEmail" in body || "role" in body) return { error: "This sign-in method is not supported." };
  const email = normalizeEmail(body.email);
  if (!email) return { error: "Enter a valid email address." };
  const mode = body.mode ?? (body.name ? "register" : "signin");
  if (mode !== "register" && mode !== "signin") return { error: "Choose registration or sign in." };
  if (mode === "signin") return { value: { email, profile: null } };
  if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 120) return { error: "Enter a name between 1 and 120 characters." };
  if (body.isInternational !== undefined && typeof body.isInternational !== "boolean") return { error: "Choose whether you are an international guest." };
  const interests = body.interests ?? [];
  if (!Array.isArray(interests) || interests.length > 12 || interests.some((interest) => typeof interest !== "string" || !interest.trim() || interest.trim().length > 40)) return { error: "Choose valid interests." };
  const locale = body.locale ?? "en";
  if (typeof locale !== "string" || locale.length > 35 || !/^[a-z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/.test(locale)) return { error: "Choose a valid language." };
  return { value: { email, profile: { name: body.name.trim(), isInternational: body.isInternational === true, interests: [...new Set((interests as string[]).map((interest) => interest.trim()))], locale } } };
}

export function parsePendingRegistration(value: string | null): PendingRegistration | null {
  if (!value) return null;
  try {
    const parsed = validateEmailSignInRequest({ ...JSON.parse(value), email: "profile@example.com", mode: "register" });
    return parsed.value?.profile ?? null;
  } catch { return null; }
}

export function canonicalAppOrigin(value: string | undefined): string | null {
  try {
    if (!value) return null;
    const url = new URL(value);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) return null;
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    return url.origin;
  } catch { return null; }
}

export function createEmailSignInToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function validEmailSignInToken(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
}

export async function hashEmailSignInToken(token: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function emailVerificationUrl(origin: string, token: string): string {
  const canonical = canonicalAppOrigin(origin);
  if (!canonical || !validEmailSignInToken(token)) throw new Error("Invalid sign-in link configuration.");
  const url = new URL("/auth/verify", canonical);
  // Fragments are not included in GET requests or access logs.
  url.hash = new URLSearchParams({ token }).toString();
  return url.toString();
}

export function isOrganizerEmail(email: string, configuredEmails: string | undefined): boolean {
  const normalized = normalizeEmail(email);
  return normalized !== null && (configuredEmails ?? "").split(",").some((item) => normalizeEmail(item) === normalized);
}

export function signInDestination(role: string): string {
  return role === "organizer" ? "/organizer" : role === "staff" ? "/staff/scan" : role === "speaker" ? "/speaker/main" : "/home";
}

export type EmailSignInTokenRecord = { tokenHash: string; email: string; pendingProfile: string | null; expiresAt: number; createdAt: number; consumedAt: number | null };
type TokenStore = {
  findUnique: (args: { where: { tokenHash: string } }) => Promise<EmailSignInTokenRecord | null>;
  updateMany: (args: { where: { tokenHash: string; expiresAt: { gt: number }; consumedAt: null }; data: { consumedAt: number } }) => Promise<{ count: number }>;
};

export async function consumeEmailSignInToken(store: TokenStore, tokenHash: string, now: number): Promise<EmailSignInTokenRecord | null> {
  const record = await store.findUnique({ where: { tokenHash } });
  if (!record || record.consumedAt !== null || !Number.isFinite(record.expiresAt) || record.expiresAt <= now || record.createdAt > now) return null;
  // Atomic single-use consumption retains request history for durable throttling.
  const consumed = await store.updateMany({ where: { tokenHash, expiresAt: { gt: now }, consumedAt: null }, data: { consumedAt: now } });
  return consumed.count === 1 ? record : null;
}
