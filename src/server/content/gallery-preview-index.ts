import type { GallerySnapshot } from "./gallery-core";
import { galleryImageMetadataKey } from "./gallery-metadata-index";

export interface GalleryImagePreviewRecord {
  url: string;
  previewDataUrl: string;
  source: "oss-tiny-derivative" | "published-poster-derivative";
  checkedAt: string;
}
interface PreviewManifest {
  schemaVersion: 1;
  generatedAt: string | null;
  entries: GalleryImagePreviewRecord[];
}

/** Accept only small, single-frame WebP payloads. Never accept remote URLs or
 * SVG/HTML data. The PNG/JPEG/WebP original is never embedded in page props. */
export function isTinyGalleryPreview(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 11000 || !/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return false;
  const encoded = value.slice("data:image/webp;base64,".length), bytes = Buffer.from(encoded, "base64");
  if (bytes.length > 8192 || bytes.length < 26 || bytes.toString("base64") !== encoded || bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WEBP" || bytes.readUInt32LE(4) + 8 !== bytes.length) return false;
  const chunk = bytes.toString("ascii", 12, 16);
  let width = 0, height = 0;
  if (chunk === "VP8X" && bytes.length >= 30) {
    if (bytes[20] & 2) return false; // No animated WebP placeholders.
    width = bytes.readUIntLE(24, 3) + 1; height = bytes.readUIntLE(27, 3) + 1;
  } else if (chunk === "VP8L" && bytes.length >= 25 && bytes[20] === 0x2f) {
    width = 1 + (bytes[21] | (bytes[22] & 0x3f) << 8);
    height = 1 + ((bytes[22] & 0xc0) >> 6 | bytes[23] << 2 | (bytes[24] & 0xf) << 10);
  } else if (chunk === "VP8 " && bytes.length >= 30 && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
    width = bytes.readUInt16LE(26) & 0x3fff; height = bytes.readUInt16LE(28) & 0x3fff;
  }
  return width > 0 && height > 0 && width <= 32 && height <= 32;
}

export function createGalleryPreviewIndex(input: unknown): ReadonlyMap<string, GalleryImagePreviewRecord> {
  const manifest = input as Partial<PreviewManifest> | null;
  if (!manifest || manifest.schemaVersion !== 1 || !Array.isArray(manifest.entries) || !(manifest.generatedAt === null || typeof manifest.generatedAt === "string" && Number.isFinite(Date.parse(manifest.generatedAt)))) throw new Error("Invalid gallery preview manifest");
  const index = new Map<string, GalleryImagePreviewRecord>();
  for (const record of manifest.entries) {
    const key = record && typeof record.url === "string" ? galleryImageMetadataKey(record.url) : null;
    const oss = key && /(?:^|\.)oss(?:-[a-z0-9-]+)?\.aliyuncs\.com$/i.test(new URL(key).hostname);
    const sourceValid = oss ? record.source === "oss-tiny-derivative" : record?.source === "published-poster-derivative";
    if (!key || !sourceValid || !isTinyGalleryPreview(record.previewDataUrl) || typeof record.checkedAt !== "string" || !Number.isFinite(Date.parse(record.checkedAt)) || index.has(key)) throw new Error("Invalid or duplicate gallery preview record");
    index.set(key, record);
  }
  return index;
}

/** Overlay only the current published snapshot, so stored previews cannot
 * authorize or revive removed media. This function performs no network I/O. */
export function overlayGalleryPreviews(snapshot: GallerySnapshot, index: ReadonlyMap<string, GalleryImagePreviewRecord>): GallerySnapshot {
  return { ...snapshot, items: snapshot.items.map(item => {
    const key = item.image ? galleryImageMetadataKey(item.image.url) : null;
    return { ...item, previewDataUrl: key ? index.get(key)?.previewDataUrl ?? null : null };
  }) };
}
