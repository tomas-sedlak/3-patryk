import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { createSession, ensureTicket } from "@/lib/auth";
import type { Role } from "@/lib/types";

export async function POST(req: Request) {
  const body = await req.json();
  const {
    name,
    email,
    role = "attendee",
    isInternational = false,
    interests = [],
    locale = "en",
    demoEmail,
  } = body as {
    name?: string;
    email?: string;
    role?: Role;
    isInternational?: boolean;
    interests?: string[];
    locale?: string;
    demoEmail?: string;
  };

  let user;

  if (demoEmail) {
    user = await prisma.user.findUnique({ where: { email: demoEmail } });
    if (!user) {
      return NextResponse.json({ error: "Demo user not found" }, { status: 404 });
    }
  } else {
    if (!name || !email) {
      return NextResponse.json({ error: "Name and email required" }, { status: 400 });
    }
    const resolvedRole: Role = isInternational ? "guest" : role;
    user = await prisma.user.upsert({
      where: { email: email.toLowerCase() },
      create: {
        name,
        email: email.toLowerCase(),
        role: resolvedRole,
        isInternational: Boolean(isInternational) || resolvedRole === "guest",
        interests: JSON.stringify(interests),
        locale,
      },
      update: {
        name,
        role: resolvedRole,
        isInternational: Boolean(isInternational) || resolvedRole === "guest",
        interests: JSON.stringify(interests),
        locale,
      },
    });
  }

  await createSession(user.id);
  if (["attendee", "guest", "speaker"].includes(user.role)) {
    await ensureTicket(user.id);
  }

  return NextResponse.json({
    ok: true,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      isInternational: user.isInternational,
    },
  });
}
