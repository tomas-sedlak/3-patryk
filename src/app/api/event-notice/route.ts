import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import {
  validateNoticeInput,
  parseEventNotice,
  type EventNotice,
} from "@/lib/event-notice";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store",
} as const;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseConfig(raw: unknown): Record<string, unknown> | null {
  if (typeof raw === "string") {
    try {
      const parsed: unknown = JSON.parse(raw);
      return isPlainObject(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return isPlainObject(raw) ? raw : null;
}

export async function GET(): Promise<NextResponse> {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized." },
        { status: 401, headers: NO_STORE_HEADERS },
      );
    }

    const event = await prisma.event.findFirst({
      select: { id: true, config: true },
    });

    if (!event) {
      return NextResponse.json(
        { error: "No event found." },
        { status: 404, headers: NO_STORE_HEADERS },
      );
    }

    const config = parseConfig(event.config);
    if (!config) {
      return NextResponse.json(
        { error: "Event configuration is invalid." },
        { status: 409, headers: NO_STORE_HEADERS },
      );
    }

    const raw = config.organizerNotice;
    const notice: EventNotice | null = parseEventNotice(raw);
    if (raw !== null && raw !== undefined && notice === null) {
      return NextResponse.json(
        { error: "Stored organizer notice is invalid." },
        { status: 409, headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json({ notice }, { status: 200, headers: NO_STORE_HEADERS });
  } catch {
    console.error("Failed to read event notice.");
    return NextResponse.json(
      { error: "Internal server error." },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  try {
    const user = await getSessionUser();
    if (!user || user.role !== "organizer") {
      return NextResponse.json(
        { error: "Forbidden." },
        { status: 403, headers: NO_STORE_HEADERS },
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON body." },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    const parsed = validateNoticeInput(body);
    if (parsed.error !== undefined) {
      return NextResponse.json(
        { error: parsed.error },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
    const value = parsed.value;

    const result = await (async () => {
      const event = await prisma.event.findFirst({
        select: { id: true, config: true },
      });
      if (!event) {
        return { status: 404 as const, notice: null as EventNotice | null };
      }

      const config = parseConfig(event.config);
      if (!config) {
        return { status: 409 as const, notice: null as EventNotice | null, error: "Event configuration is invalid." };
      }

      const nextConfig: Record<string, unknown> = { ...config };
      let notice: EventNotice | null;

      if (value.clear === true) {
        delete nextConfig.organizerNotice;
        notice = null;
      } else {
        notice = {
          title: value.title,
          message: value.message,
          updatedAt: new Date().toISOString(),
        };
        nextConfig.organizerNotice = notice;
      }

      // Compare-and-swap prevents another settings/notice save from being overwritten.
      const saved = await prisma.event.updateMany({
        where: { id: event.id, config: event.config },
        data: { config: JSON.stringify(nextConfig) },
      });
      if (saved.count !== 1) {
        return { status: 409 as const, notice: null as EventNotice | null, error: "Event settings changed while saving. Refresh and retry." };
      }

      return { status: 200 as const, notice };
    })();

    if (result.status === 404) {
      return NextResponse.json(
        { error: "No event found." },
        { status: 404, headers: NO_STORE_HEADERS },
      );
    }
    if (result.status === 409) {
      return NextResponse.json(
        { error: result.error },
        { status: 409, headers: NO_STORE_HEADERS },
      );
    }

    revalidatePath("/home");
    revalidatePath("/agenda");
    revalidatePath("/organizer");

    return NextResponse.json(
      { notice: result.notice },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch {
    console.error("Failed to update event notice.");
    return NextResponse.json(
      { error: "Internal server error." },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
