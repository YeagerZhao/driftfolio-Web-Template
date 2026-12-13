"use client";
import { ossDisplaySource, supportsOssDisplay } from "@/lib/oss-image";
import type { GalleryMediaItem } from "@/types/journey-gallery";
import { decodeJourneyImage, getDecodedJourneyImage, journeyDisplayTarget } from "./gallery-decoded-images";

type Box = { width: number; height: number };
const canPreload = (item: GalleryMediaItem) => item.kind === "image" && item.image && supportsOssDisplay(item.image.url);

export function journeyDetailBox(): Box {
  const width = window.innerWidth, height = window.innerHeight;
  const mobile = width <= 800 || width <= 1100 && height <= 600 && window.matchMedia("(pointer:coarse)").matches;
  const dialogWidth = Math.min(1500, width * .96);
  return mobile ? { width, height: Math.max(320, height * .58) }
    : { width: Math.min(dialogWidth * .7, dialogWidth - 270), height: Math.min(900, height * .92) };
}

/** Only explicit mouse intent requests detail quality before a viewer opens. */
export async function preloadJourneyImage(item: GalleryMediaItem, tier: "detail" | "viewer", box: Box, signal: AbortSignal) {
  if (!canPreload(item) || signal.aborted) return;
  const target = journeyDisplayTarget(item, tier, box), cached = getDecodedJourneyImage(item);
  if (cached && (cached.rank > target.rank || cached.rank === target.rank && cached.pixels >= target.pixels)) return;
  await decodeJourneyImage(item, target, signal, "low");
}

/** Load the current M/L first; warm at most the two adjacent S images.
 * Original bytes are requested only by the viewer after an explicit zoom.
 * Ordinary URLs have no assumed derivative service and are not speculatively loaded. */
export async function preloadJourneyNeighborhood(item: GalleryMediaItem, neighbors: GalleryMediaItem[], layer: "detail" | "viewer", box: Box, signal: AbortSignal) {
  if (!canPreload(item) || signal.aborted) return;
  const target = journeyDisplayTarget(item, layer, box), cached = getDecodedJourneyImage(item);
  if (!cached || cached.rank < target.rank || cached.rank === target.rank && cached.pixels < target.pixels) await decodeJourneyImage(item, target, signal);
  if (signal.aborted) return;
  const seen = new Set([item.mediaId]);
  const adjacent = neighbors.filter(neighbor => { if (!canPreload(neighbor) || seen.has(neighbor.mediaId)) return false; seen.add(neighbor.mediaId); return true; }).slice(0, 2);
  await Promise.all(adjacent.map(async neighbor => {
    if (signal.aborted || getDecodedJourneyImage(neighbor)) return;
    const source = ossDisplaySource(neighbor.image!.url, "grid", { width: neighbor.image?.width, height: neighbor.image?.height, displayWidth: Math.min(box.width, 640), dpr: 1 });
    try { await decodeJourneyImage(neighbor, { src: source.src, rank: 1, pixels: source.width && source.height ? source.width * source.height : 1_500_000 }, signal, "low"); } catch { /* A later visit can retry. */ }
  }));
}
