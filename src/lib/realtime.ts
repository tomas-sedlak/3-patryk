import type { RealtimeEvent } from "./types";

/** Mutations persist state; clients read it across Worker isolates via /api/realtime. */
export function publish(event: RealtimeEvent): void {
  // Retain the mutation-handler boundary without a process-local event bus.
  void event;
}
