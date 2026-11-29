export type R2ObjectBody = {
  body: ReadableStream;
  httpEtag: string;
  httpMetadata?: { contentType?: string };
};

export type UploadBucket = {
  put(key: string, value: ArrayBuffer, options: { httpMetadata: { contentType: string } }): Promise<unknown>;
  get(key: string): Promise<R2ObjectBody | null>;
};

export type EmailBinding = {
  send(message: { from: string; to: string; subject: string; html: string; text: string }): Promise<{ messageId: string }>;
};

export type CloudflareBindings = {
  DB?: unknown;
  UPLOADS?: UploadBucket;
  EMAIL?: EmailBinding;
  APP_URL?: string;
  CLOUDFLARE_EMAIL_FROM?: string;
};

/** Undefined only for the existing Node development server. */
export async function getCloudflareEnv(): Promise<CloudflareBindings | undefined> {
  try {
    const { env } = await import(/* webpackIgnore: true */ "cloudflare:workers");
    return env as CloudflareBindings;
  } catch (error) {
    if ("WebSocketPair" in globalThis) throw error;
    return undefined;
  }
}
