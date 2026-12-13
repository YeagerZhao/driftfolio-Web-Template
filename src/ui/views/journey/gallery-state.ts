import type { GalleryMediaItem, GalleryMediaLocation, GalleryNavigationMonth, GalleryQuery, GalleryQueryInput } from "@/types/journey-gallery";

/** Page navigation is always a continuous date flow; API legacy scopes stay separate. */
export function galleryFlowQuery(query: GalleryQuery): GalleryQuery {
  return { ...query, albumId: null, month: null, cursor: null, sort: "date" };
}

export function galleryNavigationTarget(navigation: GalleryNavigationMonth[], anchor: string, month?: string | null): string | null {
  if (anchor.startsWith("month:")) return navigation.find(entry => entry.key === anchor.slice(6))?.targetMediaId ?? null;
  const months = month ? navigation.filter(entry => entry.key === month) : navigation;
  for (const entry of months) {
    const album = entry.albums.find(value => value.id === anchor || value.slug === anchor);
    if (album) return album.targetMediaId;
  }
  return null;
}

export function appendGalleryItems(previous: GalleryMediaItem[], next: GalleryMediaItem[]) {
  const known = new Set(previous.map(item => item.mediaId));
  return [...previous, ...next.filter(item => { if (known.has(item.mediaId)) return false; known.add(item.mediaId); return true; })];
}

/** Keep three usable columns even at a narrow phone container. */
export function galleryColumns(width: number) {
  return width < 1360 ? 3 : 4;
}

export function isGalleryPanorama(item: GalleryMediaItem) {
  const width = item.image?.width, height = item.image?.height;
  return item.kind === "image" && typeof width === "number" && typeof height === "number"
    && Number.isFinite(width) && Number.isFinite(height) && height > 0 && width / height >= 2.5;
}

export function galleryLayerQuery(query: GalleryQuery, imagesOnly: boolean): GalleryQuery {
  return { ...query, kind: imagesOnly ? "image" : query.kind, cursor: null };
}
export function galleryViewerSequence(location: GalleryMediaLocation, imagesOnly: boolean): Array<GalleryMediaItem | { mediaId: string }> {
  if (imagesOnly && location.item.kind !== "image") return [];
  const selected = imagesOnly ? location.page.items.filter(item => item.kind === "image") : location.page.items;
  const values: Array<GalleryMediaItem | { mediaId: string }> = selected.some(item => item.mediaId === location.item.mediaId) ? [...selected] : [location.item];
  // Do not use mixed-media neighbors while the image-only scope is still loading.
  if (!imagesOnly || location.page.query.kind === "image") {
    if (location.previousMediaId && !values.some(item => item.mediaId === location.previousMediaId)) values.unshift({ mediaId: location.previousMediaId });
    if (location.nextMediaId && !values.some(item => item.mediaId === location.nextMediaId)) values.push({ mediaId: location.nextMediaId });
  }
  return values;
}
export function partitionGalleryItems(items: GalleryMediaItem[]) {
  const ready: GalleryMediaItem[] = [], pending: GalleryMediaItem[] = [];
  for (const item of items) {
    const width = item.image?.width, height = item.image?.height;
    (typeof width === "number" && typeof height === "number" && Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0 ? ready : pending).push(item);
  }
  return { ready, pending };
}
export function gallerySearch(query: GalleryQueryInput, extra: Record<string, string | null | undefined> = {}) {
  const params = new URLSearchParams();
  for (const key of ["locale", "q", "kind", "albumId", "month", "cursor", "fallback", "sort"] as const) { const value = query[key]; if (value && !(key === "kind" && value === "all") && !(key === "fallback" && value === "none")) params.set(key, value); }
  if (query.limit) params.set("limit", String(query.limit));
  for (const [key, value] of Object.entries(extra)) if (value) params.set(key, value);
  return params;
}
export function readGalleryQuery(search: string, base: GalleryQuery): GalleryQuery {
  const params = new URLSearchParams(search);
  return { ...base, q: params.get("q") ?? "", kind: params.get("kind") === "image" ? "image" : params.get("kind") === "video" ? "video" : "all", albumId: params.get("albumId") || params.get("album") || base.albumId, month: params.get("month"), cursor: null };
}
