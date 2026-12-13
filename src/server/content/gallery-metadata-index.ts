import type { GallerySnapshot } from "./gallery-core";

export interface GalleryImageMetadataRecord {
  url: string;
  width: number;
  height: number;
  source: "oss-image-info" | "published-poster-header";
  checkedAt: string;
}
export interface GalleryImageMetadataManifest {
  schemaVersion: 1;
  generatedAt: string | null;
  entries: GalleryImageMetadataRecord[];
}

const ossHost = (host: string) => /(?:^|\.)oss(?:-[a-z0-9-]+)?\.aliyuncs\.com$/i.test(host);
const posterHost = (host: string) => /^(?:i[0-9]\.hdslb\.com|i\.ytimg\.com|img\.youtube\.com)$/i.test(host);

/** Exact published resource identity, never a filename/aspect-ratio heuristic.
 * This accepts stored measurements only; it grants no network access. */
export function galleryImageMetadataKey(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443") || !(ossHost(url.hostname) || posterHost(url.hostname))) return null;
    url.hash = "";
    url.searchParams.sort();
    return url.toString();
  } catch { return null; }
}

const dimension = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0 && n <= 100000;
export function createGalleryImageMetadataIndex(input: unknown): ReadonlyMap<string, GalleryImageMetadataRecord> {
  const manifest = input as Partial<GalleryImageMetadataManifest> | null;
  if (!manifest || manifest.schemaVersion !== 1 || !Array.isArray(manifest.entries) || !(manifest.generatedAt === null || typeof manifest.generatedAt === "string" && Number.isFinite(Date.parse(manifest.generatedAt)))) throw new Error("Invalid gallery image metadata manifest");
  const index = new Map<string, GalleryImageMetadataRecord>();
  for (const record of manifest.entries) {
    const key = record && typeof record.url === "string" ? galleryImageMetadataKey(record.url) : null;
    const host = key ? new URL(key).hostname : "";
    const sourceMatches = record?.source === "oss-image-info" ? ossHost(host) : record?.source === "published-poster-header" && posterHost(host);
    if (!key || !dimension(record.width) || !dimension(record.height) || !sourceMatches || typeof record.checkedAt !== "string" || !Number.isFinite(Date.parse(record.checkedAt)) || index.has(key)) throw new Error("Invalid or duplicate gallery image metadata record");
    index.set(key, record);
  }
  return index;
}

/** Proven source dimensions win. Stored OSS info or bounded published-poster
 * measurements only fill an absent complete pair in the published snapshot.
 * Layout enrichment does not change content identity, membership or cursor scope. */
export function overlayGalleryImageMetadata(snapshot: GallerySnapshot, index: ReadonlyMap<string, GalleryImageMetadataRecord>): GallerySnapshot {
  return {
    ...snapshot,
    items: snapshot.items.map(item => {
      if (!item.image || dimension(item.image.width) && dimension(item.image.height)) return item;
      const key = galleryImageMetadataKey(item.image.url), record = key ? index.get(key) : undefined;
      return record ? { ...item, image: { ...item.image, width: record.width, height: record.height } } : item;
    }),
  };
}
