const MAX_FILE = 25_000_000;
const MAX_ENTRY = 20 * 1024 * 1024;
const MAX_EXPANDED = 100 * 1024 * 1024;
const MAX_SLIDES = 50;
const MAX_OUTPUT = 50_000_000;
const invalidArchive = () => new Error("This PowerPoint file is damaged or uses an unsupported ZIP format.");

export function validatePptxFile(file: Pick<File, "name" | "size">): void {
  if (!/\.pptx$/i.test(file.name)) throw new Error("Choose a .pptx PowerPoint file.");
  if (!file.size || file.size > MAX_FILE) throw new Error("PowerPoint files must be between 1 byte and 25 MB.");
}

function checkXml(text: string, name: string): void {
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error("PowerPoint files containing XML entity declarations are not supported.");
  if (name.endsWith(".rels")) {
    for (const rel of text.matchAll(/<(?:\w+:)?Relationship\b[^>]*>/gi)) {
      if (/\bTargetMode\s*=\s*["']External["']/i.test(rel[0]) && !/\bType\s*=\s*["'][^"']*\/hyperlink["']/i.test(rel[0])) {
        throw new Error("This presentation links to external media. Embed the images in PowerPoint before importing it.");
      }
    }
  }
  if (name === "ppt/presentation.xml") {
    if ([...text.matchAll(/<(?:\w+:)?sldId\b/g)].length > MAX_SLIDES) throw new Error("Import at most 50 slides at a time.");
  }
}

async function inspectEntry(bytes: Uint8Array, method: number, expected: number, name: string): Promise<number> {
  const keepText = /\.(xml|rels)$/i.test(name);
  if (method === 0) {
    if (bytes.length !== expected) throw invalidArchive();
    if (keepText) checkXml(new TextDecoder().decode(bytes), name);
    return bytes.length;
  }
  if (typeof DecompressionStream === "undefined") throw new Error("PowerPoint import requires a browser with ZIP decompression support.");
  const stream = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_ENTRY || total > expected) {
        await reader.cancel();
        throw new Error("This PowerPoint file expands beyond the import limits.");
      }
      if (keepText) chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (total !== expected) throw invalidArchive();
  if (keepText) {
    const output = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { output.set(chunk, offset); offset += chunk.length; }
    checkXml(new TextDecoder().decode(output), name);
  }
  return total;
}

/** Bound both declared and actual ZIP expansion before handing data to the renderer. */
export async function inspectPptxArchive(buffer: ArrayBuffer): Promise<void> {
  const bytes = new Uint8Array(buffer);
  if (!bytes.length || bytes.length > MAX_FILE) throw new Error("PowerPoint files must be no larger than 25 MB.");
  const view = new DataView(buffer);
  let end = -1;
  for (let position = bytes.length - 22; position >= Math.max(0, bytes.length - 65557); position--) {
    if (view.getUint32(position, true) === 0x06054b50 && position + 22 + view.getUint16(position + 20, true) === bytes.length) {
      end = position; break;
    }
  }
  if (end < 0 || view.getUint16(end + 4, true) !== 0 || view.getUint16(end + 6, true) !== 0) throw invalidArchive();
  const count = view.getUint16(end + 10, true);
  const directorySize = view.getUint32(end + 12, true);
  const directoryStart = view.getUint32(end + 16, true);
  if (count === 0 || count > 2000 || count !== view.getUint16(end + 8, true) || directoryStart + directorySize !== end) throw invalidArchive();
  const names = new Set<string>();
  const ranges: [number, number][] = [];
  let position = directoryStart;
  let declaredTotal = 0;
  let actualTotal = 0;
  let slides = 0;
  for (let index = 0; index < count; index++) {
    if (position + 46 > end || view.getUint32(position, true) !== 0x02014b50) throw invalidArchive();
    const flags = view.getUint16(position + 8, true);
    const method = view.getUint16(position + 10, true);
    const compressed = view.getUint32(position + 20, true);
    const expanded = view.getUint32(position + 24, true);
    const nameLength = view.getUint16(position + 28, true);
    const extraLength = view.getUint16(position + 30, true);
    const commentLength = view.getUint16(position + 32, true);
    const disk = view.getUint16(position + 34, true);
    const local = view.getUint32(position + 42, true);
    const next = position + 46 + nameLength + extraLength + commentLength;
    if (next > end || disk !== 0 || flags & 1 || ![0, 8].includes(method) || local === 0xffffffff) throw invalidArchive();
    const name = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(position + 46, position + 46 + nameLength));
    if (!name || name.startsWith("/") || /[\\\x00-\x1f:]/.test(name) || name.split("/").some((part) => part === ".." || part === "." || part === "__proto__") || names.has(name)) throw invalidArchive();
    names.add(name);
    declaredTotal += expanded;
    if (expanded > MAX_ENTRY || declaredTotal > MAX_EXPANDED) throw new Error("This PowerPoint file expands beyond the 100 MB import limit.");
    if (/^ppt\/slides\/slide\d+\.xml$/.test(name) && ++slides > MAX_SLIDES) throw new Error("Import at most 50 slides at a time.");
    if (/\.svg$/i.test(name)) throw new Error("This presentation contains SVG artwork. Export those images as PNG in PowerPoint before importing it.");
    if (local + 30 > directoryStart || view.getUint32(local, true) !== 0x04034b50 || view.getUint16(local + 8, true) !== method || view.getUint16(local + 6, true) !== flags) throw invalidArchive();
    const localNameLength = view.getUint16(local + 26, true);
    const localExtraLength = view.getUint16(local + 28, true);
    const start = local + 30 + localNameLength + localExtraLength;
    if (start + compressed > directoryStart || new TextDecoder().decode(bytes.subarray(local + 30, local + 30 + localNameLength)) !== name) throw invalidArchive();
    if (ranges.some(([from, to]) => local < to && start + compressed > from)) throw invalidArchive();
    ranges.push([local, start + compressed]);
    actualTotal += await inspectEntry(bytes.subarray(start, start + compressed), method, expanded, name);
    if (actualTotal > MAX_EXPANDED) throw new Error("This PowerPoint file expands beyond the 100 MB import limit.");
    position = next;
  }
  if (position !== end || slides === 0 || !names.has("[Content_Types].xml") || !names.has("ppt/presentation.xml") || !names.has("ppt/_rels/presentation.xml.rels")) throw invalidArchive();
}

type Renderer = {
  slideCount: number;
  slideSize: { cx: number; cy: number };
  load(buffer: ArrayBuffer): Promise<void>;
  renderSlide(index: number, canvas: HTMLCanvasElement, width: number): Promise<void>;
  destroy(): void;
};

export async function importPptx(file: File, onProgress?: (progress: number, message: string) => void, signal?: AbortSignal): Promise<File[]> {
  validatePptxFile(file);
  if (typeof document === "undefined") throw new Error("PowerPoint import is available in the browser.");
  signal?.throwIfAborted();
  onProgress?.(0, "Checking PowerPoint file…");
  const buffer = await file.arrayBuffer();
  await inspectPptxArchive(buffer);
  signal?.throwIfAborted();
  // The renderer is loaded only when a speaker chooses a PowerPoint file.
  // @ts-expect-error pptx-browser 4.1.5 publishes JavaScript without declarations.
  const rendererModule = await import("pptx-browser") as { PptxRenderer: new () => Renderer };
  const renderer = new rendererModule.PptxRenderer();
  const canvas = document.createElement("canvas");
  try {
    await renderer.load(buffer);
    if (!renderer.slideCount || renderer.slideCount > MAX_SLIDES) throw new Error("Import a presentation containing 1–50 slides.");
    const { cx, cy } = renderer.slideSize;
    const height = Math.round(1280 * cy / cx);
    if (![cx, cy, height].every(Number.isFinite) || cx <= 0 || cy <= 0 || height < 128 || height > 4096) throw new Error("This presentation uses unsupported slide dimensions.");
    const slides: File[] = [];
    let total = 0;
    for (let index = 0; index < renderer.slideCount; index++) {
      signal?.throwIfAborted();
      onProgress?.(index / renderer.slideCount, `Preparing slide ${index + 1} of ${renderer.slideCount}…`);
      await renderer.renderSlide(index, canvas, 1280);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Could not convert this slide to an image.")), "image/jpeg", 0.9));
      total += blob.size;
      if (blob.size > 5_000_000 || total > MAX_OUTPUT) throw new Error("The converted presentation is too large. Reduce its image sizes before importing it.");
      slides.push(new File([blob], `slide-${String(index + 1).padStart(2, "0")}.jpg`, { type: "image/jpeg" }));
    }
    signal?.throwIfAborted();
    onProgress?.(1, "Slides converted.");
    return slides;
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error("Could not import this PowerPoint file. Export the slides as images and upload them instead.");
  } finally {
    renderer.destroy();
    canvas.width = canvas.height = 0;
  }
}
