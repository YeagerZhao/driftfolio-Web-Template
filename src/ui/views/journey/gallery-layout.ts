import { computeMasonryLayout, type Photo } from "react-photo-album";

export interface GalleryLayoutRun<T> { panorama: boolean; photos: T[] }
export interface GalleryTailMetrics {
  columns: number;
  columnWidth: number;
  heights: number[];
  tallest: number;
  range: number;
  meanGap: number;
  emptyArea: number;
}
export interface GalleryBoundaryDecision {
  key: string;
  month: string | null;
  /** Counts normal photos in this month, not CMS sequence or a media index. */
  originalBoundary: number;
  boundary: number;
  shift: number;
  reason: "moved" | "balanced" | "insufficient-improvement" | "pending-lookahead" | "invalid-geometry";
  before: GalleryTailMetrics | null;
  after: GalleryTailMetrics | null;
}
export interface GalleryLayoutOptions<T> {
  containerWidth: number;
  columns: number;
  spacing: number;
  padding?: number;
  isPanorama: (photo: T) => boolean;
  getKey: (photo: T) => string;
  /** Optional safety boundary when a caller supplies more than one month. */
  getMonth?: (photo: T) => string;
  /** False only for a still-loading final month. Earlier months are closed. */
  complete?: boolean;
}

const WINDOW = 6;
const EPSILON = 1e-6;

/** Read the public RPA layout model, including its own shortest-column and
 * 1px tie behavior. This only measures candidate seams; RPA still renders. */
export function measureGalleryTail<T extends Photo>(photos: readonly T[], geometry: Pick<GalleryLayoutOptions<T>, "containerWidth" | "columns" | "spacing" | "padding">): GalleryTailMetrics | null {
  const { containerWidth, columns, spacing, padding = 0 } = geometry;
  if (!Number.isFinite(containerWidth) || containerWidth <= 0 || !Number.isInteger(columns) || columns < 1 || !Number.isFinite(spacing) || spacing < 0 || !Number.isFinite(padding) || padding < 0 || photos.some(photo => !Number.isFinite(photo.width) || !Number.isFinite(photo.height) || photo.width <= 0 || photo.height <= 0)) return null;
  const model = computeMasonryLayout(photos, spacing, padding, containerWidth, columns);
  if (!model) return null;
  const actualColumns = model.tracks.length;
  const columnWidth = (containerWidth - spacing * (actualColumns - 1) - 2 * padding * actualColumns) / actualColumns;
  const heights = model.tracks.map(track => track.photos.reduce((sum, photo) => sum + photo.height + 2 * padding, 0) + Math.max(0, track.photos.length - 1) * spacing);
  const tallest = Math.max(0, ...heights);
  const gaps = heights.map(height => tallest - height);
  const meanGap = gaps.reduce((sum, gap) => sum + gap, 0) / actualColumns;
  return { columns: actualColumns, columnWidth, heights, tallest, range: Math.max(0, ...gaps), meanGap, emptyArea: meanGap * actualColumns * (columnWidth + 2 * padding) };
}

function originalRuns<T>(photos: readonly T[], isPanorama: (photo: T) => boolean): GalleryLayoutRun<T>[] {
  const runs: GalleryLayoutRun<T>[] = [];
  for (const photo of photos) {
    const panorama = isPanorama(photo), previous = runs.at(-1);
    if (!panorama && previous && !previous.panorama) previous.photos.push(photo);
    else runs.push({ panorama, photos: [photo] });
  }
  return runs;
}

function seamTotals<T extends Photo>(runs: GalleryLayoutRun<T>[], options: GalleryLayoutOptions<T>) {
  let rangeSum = 0, emptyArea = 0;
  for (let index = 0; index < runs.length; index++) {
    if (!runs[index].panorama) continue;
    const previous = runs[index - 1];
    const metrics = measureGalleryTail(previous && !previous.panorama ? previous.photos : [], options);
    if (metrics) { rangeSum += metrics.range; emptyArea += metrics.emptyArea; }
  }
  return { rangeSum, emptyArea };
}

/** Move only panorama boundaries across at most six adjacent normal photos.
 * Normal photos and panoramas each retain their own relative order. Candidate
 * windows cannot cross another panorama or month. A small residual gap is
 * preferred to moving many photos for a near-invisible improvement.
 *
 * The score only depends on the preceding fixed prefix and a closed +/-6
 * window. An incomplete pagination tail is left alone until six normal photos
 * of lookahead (or its closing panorama/month/end) arrive. Once settled,
 * appending beyond that window cannot revise an earlier decision. */
export function optimizeGalleryLayout<T extends Photo>(photos: readonly T[], options: GalleryLayoutOptions<T>) {
  const segments: Array<{ month: string | null; photos: T[] }> = [];
  for (const photo of photos) {
    const month = options.getMonth?.(photo) ?? null, previous = segments.at(-1);
    if (previous && previous.month === month) previous.photos.push(photo);
    else segments.push({ month, photos: [photo] });
  }
  const runs: GalleryLayoutRun<T>[] = [], decisions: GalleryBoundaryDecision[] = [];
  const beforeTotals = { rangeSum: 0, emptyArea: 0 }, afterTotals = { rangeSum: 0, emptyArea: 0 };
  for (let segmentIndex = 0; segmentIndex < segments.length; segmentIndex++) {
    const segment = segments[segmentIndex];
    const runStart = runs.length;
    const baseline = seamTotals(originalRuns(segment.photos, options.isPanorama), options);
    beforeTotals.rangeSum += baseline.rangeSum; beforeTotals.emptyArea += baseline.emptyArea;
    const normal: T[] = [];
    const panoramas: Array<{ photo: T; boundary: number }> = [];
    for (const photo of segment.photos) {
      if (options.isPanorama(photo)) panoramas.push({ photo, boundary: normal.length });
      else normal.push(photo);
    }
    let previousBoundary = 0;
    for (let index = 0; index < panoramas.length; index++) {
      const panorama = panoramas[index], key = options.getKey(panorama.photo);
      const originalBoundary = panorama.boundary;
      const previousOriginal = panoramas[index - 1]?.boundary ?? 0;
      const following = panoramas[index + 1];
      const lower = Math.max(previousBoundary, previousOriginal, originalBoundary - WINDOW);
      const upper = Math.min(following?.boundary ?? normal.length, originalBoundary + WINDOW);
      const before = measureGalleryTail(normal.slice(previousBoundary, originalBoundary), options);
      let boundary = originalBoundary, after = before;
      let reason: GalleryBoundaryDecision["reason"] = "insufficient-improvement";
      const hasLookahead = Boolean(following) || segmentIndex < segments.length - 1 || options.complete !== false || normal.length - originalBoundary >= WINDOW;
      if (!before) reason = "invalid-geometry";
      else if (!hasLookahead) reason = "pending-lookahead";
      else {
        // These are seam-selection tolerances in CSS pixels, not layout sizing
        // or a visual/performance guarantee. No image is cropped or stretched.
        const tolerance = Math.max(4, options.spacing * 1.5, before.columnWidth * 0.07);
        const movementPenalty = Math.max(3, before.columnWidth * 0.045);
        const cost = (metrics: GalleryTailMetrics, shift: number) => Math.max(0, metrics.range - tolerance) + 0.25 * Math.max(0, metrics.meanGap - tolerance / 2) + Math.abs(shift) * movementPenalty;
        const baselineCost = cost(before, 0);
        let bestCost = baselineCost, bestBoundary = originalBoundary, bestMetrics = before;
        if (before.range <= tolerance) reason = "balanced";
        else {
          for (let candidate = lower; candidate <= upper; candidate++) {
            const metrics = measureGalleryTail(normal.slice(previousBoundary, candidate), options);
            if (!metrics) continue;
            const candidateCost = cost(metrics, candidate - originalBoundary);
            const distance = Math.abs(candidate - originalBoundary), bestDistance = Math.abs(bestBoundary - originalBoundary);
            if (candidateCost < bestCost - EPSILON || Math.abs(candidateCost - bestCost) <= EPSILON && (distance < bestDistance || distance === bestDistance && candidate < bestBoundary)) {
              bestCost = candidateCost; bestBoundary = candidate; bestMetrics = metrics;
            }
          }
          const improvement = before.range - bestMetrics.range;
          if (bestBoundary !== originalBoundary && bestCost < baselineCost && improvement >= Math.max(8, before.columnWidth * 0.08) && improvement >= before.range * 0.2 && bestMetrics.emptyArea < before.emptyArea) {
            boundary = bestBoundary; after = bestMetrics; reason = "moved";
          }
        }
      }
      if (boundary > previousBoundary) runs.push({ panorama: false, photos: normal.slice(previousBoundary, boundary) });
      runs.push({ panorama: true, photos: [panorama.photo] });
      decisions.push({ key, month: segment.month, originalBoundary, boundary, shift: boundary - originalBoundary, reason, before, after });
      previousBoundary = boundary;
    }
    if (normal.length > previousBoundary) runs.push({ panorama: false, photos: normal.slice(previousBoundary) });
    const optimized = seamTotals(runs.slice(runStart), options);
    afterTotals.rangeSum += optimized.rangeSum; afterTotals.emptyArea += optimized.emptyArea;
  }
  return { runs, metrics: { before: beforeTotals, after: afterTotals, decisions } };
}
