import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { validateEventSettings } from "@/lib/event-settings";

const revalidatedPaths = ["/", "/home", "/agenda", "/map", "/ticket", "/recap", "/organizer"];

export async function PATCH(req: Request) {
  const user = await getSessionUser();
  if (!user || user.role !== "organizer") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const parsed = validateEventSettings(body);
  if (parsed.error !== undefined) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const settings = parsed.value;

  try {
    const result = await (async () => {
      const current = await prisma.event.findFirst({ select: { id: true, config: true } });
      if (!current) return { status: 404 as const, error: "No event found." };

      let config: Record<string, unknown>;
      try {
        const stored: unknown = JSON.parse(current.config || "");
        if (!stored || typeof stored !== "object" || Array.isArray(stored)) {
          return { status: 409 as const, error: "Event configuration is invalid." };
        }
        config = stored as Record<string, unknown>;
      } catch {
        return { status: 409 as const, error: "Event configuration is invalid." };
      }

      // Only the validated settings change; slug, venues, sessions, tasks and other config fields are preserved.
      // Update row fields and config atomically only if the config read is still current.
      const saved = await prisma.event.updateMany({
        where: { id: current.id, config: current.config },
        data: { ...settings, config: JSON.stringify({ ...config, ...settings }) },
      });
      if (saved.count !== 1) return { status: 409 as const, error: "Event settings changed while saving. Refresh and retry." };
      return { status: 200 as const, event: settings };
    })();

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    for (const path of revalidatedPaths) revalidatePath(path);
    return NextResponse.json({ event: result.event });
  } catch (error) {
    console.error("Event settings update failed", error);
    return NextResponse.json({ error: "Could not save event settings. Please retry." }, { status: 500 });
  }
}
