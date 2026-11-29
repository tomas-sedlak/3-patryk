import { getSessionUser } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare-env";
import { validUploadKey } from "@/lib/storage";

export async function GET(_request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const user = await getSessionUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const key = (await params).key.join("/");
  if (!validUploadKey(key)) return new Response("Not found", { status: 404 });
  const env = await getCloudflareEnv();
  if (!env?.UPLOADS) return new Response("Storage unavailable", { status: 503 });
  const object = await env.UPLOADS.get(key);
  if (!object) return new Response("Not found", { status: 404 });
  return new Response(object.body, {
    headers: {
      "Content-Type": object.httpMetadata?.contentType ?? "application/octet-stream",
      "Cache-Control": "private, max-age=31536000, immutable",
      "ETag": object.httpEtag,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
