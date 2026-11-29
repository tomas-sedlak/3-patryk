import { createHash } from "crypto";
import { SignJWT, jwtVerify } from "jose";

function secret() {
  const value = process.env.TICKET_JWT_SECRET;
  if (!value || value.length < 32) throw new Error("TICKET_JWT_SECRET must contain at least 32 characters.");
  return new TextEncoder().encode(value);
}

export async function createTicketToken(ticketId: string) {
  return new SignJWT({ typ: "entrance", tid: ticketId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secret());
}

export async function createHandshakeToken(userId: string) {
  return new SignJWT({ typ: "handshake", uid: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("2d")
    .sign(secret());
}

export async function createRoomToken(sessionId: string) {
  return new SignJWT({ typ: "room", sid: sessionId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("2d")
    .sign(secret());
}

export type ScannedPayload =
  | { typ: "entrance"; tid: string }
  | { typ: "handshake"; uid: string }
  | { typ: "room"; sid: string };

export async function verifyScanToken(token: string): Promise<ScannedPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    const typ = payload.typ as string;
    if (typ === "entrance" && typeof payload.tid === "string") {
      return { typ: "entrance", tid: payload.tid };
    }
    if (typ === "handshake" && typeof payload.uid === "string") {
      return { typ: "handshake", uid: payload.uid };
    }
    if (typ === "room" && typeof payload.sid === "string") {
      return { typ: "room", sid: payload.sid };
    }
    return null;
  } catch {
    return null;
  }
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function getEntranceQrValue(ticketId: string) {
  return createTicketToken(ticketId);
}
