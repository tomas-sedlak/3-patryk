import type { RealtimeEvent } from "./types";

type Client = {
  id: string;
  channels: Set<string>;
  enqueue: (chunk: string) => void;
};

const globalStore = globalThis as unknown as {
  daypathClients?: Map<string, Client>;
};

function clients() {
  if (!globalStore.daypathClients) {
    globalStore.daypathClients = new Map();
  }
  return globalStore.daypathClients;
}

export function subscribe(id: string, channelList: string[], enqueue: (chunk: string) => void) {
  const channels = new Set(channelList);
  clients().set(id, { id, channels, enqueue });
  return () => {
    clients().delete(id);
  };
}

export function publish(event: RealtimeEvent) {
  const line = `data: ${JSON.stringify(event)}\n\n`;
  for (const client of clients().values()) {
    if (client.channels.has(event.channel) || client.channels.has("*")) {
      try {
        client.enqueue(line);
      } catch {
        clients().delete(client.id);
      }
    }
  }
}

export function heartbeat() {
  const line = `data: ${JSON.stringify({ channel: "*", type: "ping", data: { t: Date.now() } } satisfies RealtimeEvent)}\n\n`;
  for (const client of clients().values()) {
    try {
      client.enqueue(line);
      client.enqueue(`: hb\n\n`);
    } catch {
      clients().delete(client.id);
    }
  }
}
