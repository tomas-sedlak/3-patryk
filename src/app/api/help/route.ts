import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { publish } from "@/lib/realtime";

const STAFF_ROLES = ["organizer", "staff"];
const MESSAGE_LIMIT = 500;

function isNotFound(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2025"
  );
}

function serverError() {
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

export async function GET() {
  const user = await getSessionUser();
  if (!user || !STAFF_ROLES.includes(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const requests = await prisma.helpRequest.findMany({
      orderBy: [{ resolved: "asc" }, { createdAt: "desc" }],
      take: 50,
    });
    return NextResponse.json({ requests });
  } catch {
    return serverError();
  }
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const rawMessage =
    typeof body === "object" && body !== null && "message" in body
      ? (body as { message?: unknown }).message
      : undefined;

  if (typeof rawMessage !== "string") {
    return NextResponse.json({ error: "Message required" }, { status: 400 });
  }

  const message = rawMessage.trim();
  if (message.length < 1 || message.length > MESSAGE_LIMIT) {
    return NextResponse.json(
      { error: `Message must be 1 to ${MESSAGE_LIMIT} characters` },
      { status: 400 },
    );
  }

  try {
    const row = await prisma.helpRequest.create({
      data: {
        userId: user.id,
        message,
      },
    });

    publish({
      channel: "help",
      type: "help",
      data: { id: row.id, message: row.message },
    });

    return NextResponse.json({ ok: true, request: row });
  } catch {
    return serverError();
  }
}

export async function PATCH(req: Request) {
  const user = await getSessionUser();
  if (!user || !STAFF_ROLES.includes(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const payload = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  const { id, resolved } = payload;

  if (typeof id !== "string" || id.trim().length === 0 || typeof resolved !== "boolean") {
    return NextResponse.json({ error: "Invalid update" }, { status: 400 });
  }

  try {
    const row = await prisma.helpRequest.update({
      where: { id },
      data: { resolved },
    });
    return NextResponse.json({ ok: true, request: row });
  } catch (error) {
    if (isNotFound(error)) {
      return NextResponse.json({ error: "Request not found" }, { status: 404 });
    }
    return serverError();
  }
}
