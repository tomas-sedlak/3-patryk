import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { starterTasks, validateTaskInput } from "@/lib/tasks";

async function organizerEvent() {
  const user = await getSessionUser();
  if (!user || user.role !== "organizer") return null;
  return prisma.event.findFirst({ select: { id: true, date: true } });
}

const taskFields = { id: true, title: true, owner: true, phase: true, status: true, dueDate: true } as const;

export async function GET() {
  const event = await organizerEvent();
  if (!event) return NextResponse.json({ error: "Organizer access and an event are required." }, { status: 403 });
  const tasks = await prisma.eventTask.findMany({ where: { eventId: event.id }, select: taskFields, orderBy: { createdAt: "asc" } });
  return NextResponse.json({ tasks });
}

async function save(req: Request, updating: boolean) {
  const event = await organizerEvent();
  if (!event) return NextResponse.json({ error: "Organizer access and an event are required." }, { status: 403 });
  let input: unknown;
  try { input = await req.json(); }
  catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }

  try {
    if (!updating && input && typeof input === "object" && "template" in input && input.template === true) {
      const templates = starterTasks(event.date);
      // Template keys make retries safe without resetting existing owners or progress.
      await prisma.$transaction(templates.map((task) => prisma.eventTask.upsert({
        where: { eventId_templateKey: { eventId: event.id, templateKey: task.templateKey } },
        create: { ...task, eventId: event.id }, update: {},
      })));
      const tasks = await prisma.eventTask.findMany({ where: { eventId: event.id }, select: taskFields, orderBy: { createdAt: "asc" } });
      revalidatePath("/organizer");
      return NextResponse.json({ tasks });
    }
    const parsed = validateTaskInput(input);
    if (parsed.error !== undefined) return NextResponse.json({ error: parsed.error }, { status: 400 });
    if (updating) {
      const id = (input as Record<string, unknown>).id;
      if (typeof id !== "string" || !id) return NextResponse.json({ error: "Task ID required." }, { status: 400 });
      const existing = await prisma.eventTask.findFirst({ where: { id, eventId: event.id }, select: { id: true } });
      if (!existing) return NextResponse.json({ error: "Task not found." }, { status: 404 });
      const task = await prisma.eventTask.update({ where: { id: existing.id }, data: parsed.value, select: taskFields });
      revalidatePath("/organizer");
      return NextResponse.json({ task });
    }
    const task = await prisma.eventTask.create({ data: { ...parsed.value, eventId: event.id }, select: taskFields });
    revalidatePath("/organizer");
    return NextResponse.json({ task }, { status: 201 });
  } catch (error) {
    console.error("Task save failed", error);
    return NextResponse.json({ error: "Could not save tasks. Please retry." }, { status: 500 });
  }
}

export async function POST(req: Request) { return save(req, false); }
export async function PATCH(req: Request) { return save(req, true); }
