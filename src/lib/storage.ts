import { getCloudflareEnv } from "./cloudflare-env";
import { uploadExtension } from "./upload-rules";
export { uploadExtension, validUploadKey } from "./upload-rules";

export async function storeImage(file: File, folder: "photos" | "slides"): Promise<string> {
  const extension = uploadExtension(file.type);
  if (!extension) throw new Error("Choose a PNG, JPEG or WebP image.");
  const key = `${folder}/${crypto.randomUUID()}.${extension}`;
  const bytes = await file.arrayBuffer();
  const env = await getCloudflareEnv();
  if (env) {
    if (!env.UPLOADS) throw new Error("Upload storage is not configured.");
    await env.UPLOADS.put(key, bytes, { httpMetadata: { contentType: file.type } });
    return `/api/files/${key}`;
  }

  // The local Node preview keeps its existing filesystem storage.
  const { mkdir, writeFile } = await import(/* webpackIgnore: true */ "node:fs/promises");
  const { join } = await import(/* webpackIgnore: true */ "node:path");
  const directory = join(process.cwd(), "public", "uploads", folder);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, key.split("/")[1]), new Uint8Array(bytes));
  return `/uploads/${key}`;
}
