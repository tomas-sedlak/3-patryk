import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "./db";
import type { Role, SessionUser } from "./types";

const COOKIE = "daypath_session";

function secret() {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("SESSION_SECRET must contain at least 32 characters.");
  return new TextEncoder().encode(value);
}

export async function createSession(userId: string) {
  const token = await new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("14d")
    .sign(secret());

  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 14,
  });
}

export async function destroySession() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, secret());
    const userId = payload.sub;
    if (!userId) return null;

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return null;

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role as Role,
      isInternational: user.isInternational,
      locale: user.locale,
      interests: JSON.parse(user.interests || "[]") as string[],
    };
  } catch {
    return null;
  }
}

export async function requireUser(roles?: Role[]) {
  const user = await getSessionUser();
  if (!user) throw new Error("UNAUTHORIZED");
  if (roles && !roles.includes(user.role) && user.role !== "organizer") {
    throw new Error("FORBIDDEN");
  }
  return user;
}

export async function ensureTicket(userId: string) {
  const existing = await prisma.ticket.findUnique({ where: { userId } });
  if (existing) return existing;

  const { createTicketToken, hashToken } = await import("./ticket");
  const ticket = await prisma.ticket.create({
    data: {
      userId,
      tokenHash: "pending",
    },
  });
  const jwt = await createTicketToken(ticket.id);
  return prisma.ticket.update({
    where: { id: ticket.id },
    data: { tokenHash: hashToken(jwt) },
  });
}
