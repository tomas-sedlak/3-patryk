const extensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function uploadExtension(contentType: string): string | null {
  return Object.hasOwn(extensions, contentType) ? extensions[contentType] : null;
}

export function validUploadKey(key: string): boolean {
  return /^(photos|slides)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/.test(key);
}
