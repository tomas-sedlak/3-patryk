import { PrismaClient } from "@prisma/client";
import { PrismaD1 } from "@prisma/adapter-d1";
import { getCloudflareEnv } from "./cloudflare-env";

type DatabaseClients = {
  daypathD1Clients?: WeakMap<object, Promise<PrismaClient>>;
  daypathLocalClient?: Promise<PrismaClient>;
};
const shared = globalThis as typeof globalThis & DatabaseClients;

async function createLocalClient() {
  // Keep native SQLite out of the Worker bundle. It is used only by next dev/start.
  const packageName = "@prisma/adapter-better-sqlite3";
  const { PrismaBetterSQLite3 } = await import(/* webpackIgnore: true */ /* @vite-ignore */ packageName) as typeof import("@prisma/adapter-better-sqlite3");
  const { resolve, isAbsolute } = await import(/* webpackIgnore: true */ "node:path");
  const configured = process.env.DATABASE_URL ?? "file:./dev.db";
  if (!configured.startsWith("file:")) throw new Error("The local database must use a file URL.");
  const file = configured.slice(5);
  // Prisma's existing SQLite URLs are relative to the prisma/schema.prisma directory.
  const path = file === ":memory:" || isAbsolute(file) ? file : resolve(process.cwd(), "prisma", file);
  return new PrismaClient({
    adapter: new PrismaBetterSQLite3({ url: path }, { timestampFormat: "unixepoch-ms" }),
  });
}

async function getClient(): Promise<PrismaClient> {
  const env = await getCloudflareEnv();
  if (env) {
    if (!env.DB || typeof env.DB !== "object") throw new Error("The D1 database binding is not configured.");
    const clients = shared.daypathD1Clients ??= new WeakMap();
    let client = clients.get(env.DB);
    if (!client) {
      client = Promise.resolve(new PrismaClient({ adapter: new PrismaD1(env.DB as ConstructorParameters<typeof PrismaD1>[0]) }));
      clients.set(env.DB, client);
    }
    return client;
  }
  return shared.daypathLocalClient ??= createLocalClient().catch((error) => {
    shared.daypathLocalClient = undefined;
    throw error;
  });
}

/** Preserve the existing awaited model-query API while resolving request bindings lazily. */
export const prisma = new Proxy({} as PrismaClient, {
  get(_target, model: string) {
    if (model === "then") return undefined;
    if (model === "$transaction") {
      return () => { throw new Error("Use atomic conditional writes or database constraints instead of interactive transactions on D1."); };
    }
    if (model.startsWith("$")) {
      return async (...args: unknown[]) => {
        const client = await getClient();
        return Reflect.apply(Reflect.get(client, model), client, args);
      };
    }
    return new Proxy({}, {
      get(_delegate, operation: string) {
        return async (...args: unknown[]) => {
          const client = await getClient();
          const delegate = Reflect.get(client, model);
          return Reflect.apply(Reflect.get(delegate, operation), delegate, args);
        };
      },
    });
  },
});
