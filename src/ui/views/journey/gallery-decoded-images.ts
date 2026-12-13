"use client";
import { ossDisplaySource } from "@/lib/oss-image";
import type { GalleryMediaItem } from "@/types/journey-gallery";

export type JourneyImageRank = 1 | 2 | 3 | 4;
export type DecodedJourneyImage = { src: string; rank: JourneyImageRank; pixels: number };
type CachedImage = DecodedJourneyImage & { mediaKey: string; image?: HTMLImageElement };
type Request = { promise: Promise<DecodedJourneyImage>; image: HTMLImageElement; users: Set<symbol>; cancel: () => void };
type Store = { decoded: Map<string, CachedImage>; pending: Map<string, Request> };
declare global { interface Window { __journeyDecodedImagesV1?: Store } }
const MAX_ENTRIES = 32, MAX_PIXELS = 24_000_000;
export const journeyImageKey = (item: GalleryMediaItem) => JSON.stringify([item.mediaId, item.image?.url]);
function store(): Store | undefined {
  if (typeof window === "undefined") return;
  return window.__journeyDecodedImagesV1 ??= { decoded: new Map(), pending: new Map() };
}
const entryKey = (item: GalleryMediaItem, src: string) => JSON.stringify([journeyImageKey(item), src]);
const aborted = () => Object.assign(new Error("Image subscriber cancelled"), { name: "AbortError" });

/** Keep detached decoded upgrade images, never gallery DOM nodes or raw masters. */
export function rememberJourneyImage(item: GalleryMediaItem, source: DecodedJourneyImage, image?: HTMLImageElement) {
  const cache = store(); if (!cache || source.rank === 4 || !source.src || source.src.startsWith("data:")) return;
  const key = entryKey(item, source.src), old = cache.decoded.get(key);
  cache.decoded.delete(key);
  cache.decoded.set(key, { ...source, pixels: Math.max(1, source.pixels), mediaKey: journeyImageKey(item), image: image || old?.image });
  let pixels = [...cache.decoded.values()].reduce((total, value) => total + value.pixels, 0);
  while (cache.decoded.size > MAX_ENTRIES || pixels > MAX_PIXELS) {
    const oldest = cache.decoded.keys().next().value!;
    pixels -= cache.decoded.get(oldest)!.pixels; cache.decoded.delete(oldest);
  }
}
export function getDecodedJourneyImage(item: GalleryMediaItem, maximumRank: number = 3): DecodedJourneyImage | undefined {
  const cache = store(); if (!cache) return;
  let best: CachedImage | undefined, selectedKey: string | undefined;
  for (const [key, value] of cache.decoded) if (value.mediaKey === journeyImageKey(item) && value.rank <= maximumRank && (!best || value.rank > best.rank || value.rank === best.rank && value.pixels > best.pixels)) { best = value; selectedKey = key; }
  if (best && selectedKey) { cache.decoded.delete(selectedKey); cache.decoded.set(selectedKey, best); return { src: best.src, rank: best.rank, pixels: best.pixels }; }
}

/** Subscribers share network/decode; cancellation never aborts another viewer. */
export function decodeJourneyImage(item: GalleryMediaItem, source: DecodedJourneyImage, signal?: AbortSignal, priority: "auto" | "low" = "auto"): Promise<DecodedJourneyImage> {
  if (signal?.aborted) return Promise.reject(aborted());
  const cache = store();
  const key = entryKey(item, source.src), hit = cache?.decoded.get(key);
  if (hit) return Promise.resolve({ ...source, pixels: hit.pixels });
  let request = cache?.pending.get(key);
  if (!request) {
    const image = new Image(); image.referrerPolicy = "no-referrer"; image.decoding = "async"; image.fetchPriority = priority;
    let done = false, rejectRequest: (reason: Error) => void;
    const promise = new Promise<DecodedJourneyImage>((resolve, reject) => {
      rejectRequest = reject;
      const failure = () => { if (!done) { done = true; cache?.pending.delete(key); reject(new Error("Image unavailable")); } };
      image.onerror = failure;
      image.onload = () => {
        (image.decode ? image.decode() : Promise.resolve()).then(() => {
          if (done) return;
          done = true; cache?.pending.delete(key);
          const value = { ...source, pixels: image.naturalWidth && image.naturalHeight ? image.naturalWidth * image.naturalHeight : source.pixels };
          rememberJourneyImage(item, value, image); resolve(value);
        }, failure);
      };
    });
    request = { promise, image, users: new Set(), cancel: () => {
      if (done) return;
      done = true; cache?.pending.delete(key); image.onload = null; image.onerror = null; image.src = ""; rejectRequest(aborted());
    } };
    cache?.pending.set(key, request); promise.catch(() => {}); image.src = source.src;
  }
  if (priority === "auto") request.image.fetchPriority = "auto";
  const shared = request, token = Symbol(); shared.users.add(token);
  return new Promise((resolve, reject) => {
    let disposed = false;
    const detach = () => { shared.users.delete(token); signal?.removeEventListener("abort", cancel); };
    const cancel = () => { if (disposed) return; disposed = true; detach(); reject(aborted()); if (!shared.users.size) shared.cancel(); };
    signal?.addEventListener("abort", cancel, { once: true });
    shared.promise.then(value => { if (!disposed) { disposed = true; detach(); resolve({ ...value, rank: source.rank }); } }, error => { if (!disposed) { disposed = true; detach(); reject(error); } });
  });
}

export function journeyDisplayTarget(item: GalleryMediaItem, tier: "detail" | "viewer", box: { width: number; height: number; dpr?: number }): DecodedJourneyImage {
  const source = ossDisplaySource(item.image!.url, tier, { width: item.image?.width, height: item.image?.height, displayWidth: box.width, displayHeight: box.height, dpr: box.dpr ?? 2 });
  return { src: source.src, rank: tier === "viewer" ? 3 : 2, pixels: source.width && source.height ? source.width * source.height : tier === "viewer" ? 8_000_000 : 4_000_000 };
}
