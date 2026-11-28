import { subscribe, heartbeat } from "@/lib/realtime";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const channels = (searchParams.get("channels") || "")
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);

  const id = crypto.randomUUID();
  let cleanup: (() => void) | undefined;
  let heart: ReturnType<typeof setInterval> | undefined;

  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      const enqueue = (chunk: string) => {
        controller.enqueue(encoder.encode(chunk));
      };
      cleanup = subscribe(id, channels.length ? channels : ["*"], enqueue);
      enqueue(`data: ${JSON.stringify({ channel: "*", type: "ping", data: { t: Date.now() } })}\n\n`);
      heart = setInterval(() => {
        try {
          enqueue(`: hb\n\n`);
        } catch {
          // closed
        }
      }, 15000);
      // occasional global heartbeat publish for multi-tab demos
      const hbPub = setInterval(() => heartbeat(), 30000);
      (cleanup as unknown as { hbPub?: ReturnType<typeof setInterval> }).hbPub = hbPub;
    },
    cancel() {
      cleanup?.();
      if (heart) clearInterval(heart);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
