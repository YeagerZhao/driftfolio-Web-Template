"use client";
import { useEffect, useRef, useState, type ImgHTMLAttributes } from "react";
import { ossDisplaySource, type OssDisplayTier } from "@/lib/oss-image";
import type { GalleryMediaItem, GalleryImageMetadata } from "@/types/journey-gallery";
import { rememberJourneyImage } from "./gallery-decoded-images";

const cache = new Map<string, Promise<GalleryImageMetadata>>();
const jobs: Array<() => void> = [];
let running = 0;
function pump() { while (running < 2 && jobs.length) jobs.shift()?.(); }
export function loadGalleryMetadata(item: GalleryMediaItem) {
  const key = JSON.stringify([item.locale, item.isFallback, item.mediaId, item.image?.url]);
  let result = cache.get(key);
  if (!result) {
    result = new Promise<GalleryImageMetadata>((resolve, reject) => {
      jobs.push(() => {
        running++;
        const request = async (): Promise<GalleryImageMetadata> => {
          for (let attempt = 0; attempt < 3; attempt++) {
            const response = await fetch(`/api/content/journey-media/${encodeURIComponent(item.mediaId)}/metadata?locale=${item.locale}&fallback=${item.isFallback ? "zh" : "none"}`);
            if (response.ok) return response.json();
            if (![429, 503].includes(response.status) || attempt === 2) throw new Error("Metadata unavailable");
            await new Promise(resolve => setTimeout(resolve, 300 * (attempt + 1)));
          }
          throw new Error("Metadata unavailable");
        };
        request()
          .then(resolve, reject).finally(() => { running--; pump(); });
      }); pump();
    });
    cache.set(key, result); result.catch(() => cache.delete(key));
    if (cache.size > 500) cache.delete(cache.keys().next().value!);
  }
  return result;
}
export const EMPTY_POSTER = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='4' height='3'%3E%3Cpath fill='%23f5f5f5' d='M0 0h4v3H0z'/%3E%3C/svg%3E";
type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "srcSet"> & { item: GalleryMediaItem; tier: OssDisplayTier; boxWidth?: number; boxHeight?: number; onDimensions?: (id: string, dimensions: GalleryImageMetadata) => void };
export function GalleryImage({ item, tier, boxWidth, boxHeight, onDimensions, alt, onLoad, onError, ...props }: Props) {
  const inGallery = tier === "grid" || tier === "panorama";
  const ref = useRef<HTMLImageElement>(null);
  const [dimensions, setDimensions] = useState({ width: item.image?.width, height: item.image?.height });
  const [failed, setFailed] = useState(false);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  useEffect(() => {
    let disposed = false;
    if (item.image?.width && item.image?.height || !item.image) return;
    const load = () => loadGalleryMetadata(item).then(value => { if (!disposed && value.width && value.height) { setDimensions(value); onDimensions?.(item.mediaId, value); } }).catch(() => {});
    const target = ref.current;
    if (!target) return;
    if (!inGallery || typeof IntersectionObserver === "undefined") { load(); return () => { disposed = true; }; }
    const observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) { observer.disconnect(); load(); } }, { rootMargin: "240px" });
    observer.observe(target); return () => { disposed = true; observer.disconnect(); };
  }, [item, inGallery, onDimensions]);
  // Panoramas use a width-constrained, source-ratio row; do not round its
  // fractional CSS height into a stricter second fit constraint.
  const source = item.image && !failed && item.image.url ? ossDisplaySource(item.image.url, tier, { ...dimensions, displayWidth: boxWidth, displayHeight: tier === "panorama" ? undefined : boxHeight, dpr: 2 }) : { src: EMPTY_POSTER };
  const register = (element: HTMLImageElement) => {
    const currentSrc = element.currentSrc || element.src;
    const commit = () => {
      if (ref.current !== element || (element.currentSrc || element.src) !== currentSrc) return;
      rememberJourneyImage(item, { src: currentSrc, rank: tier === "viewer" ? 3 : tier === "detail" ? 2 : 1, pixels: element.naturalWidth * element.naturalHeight });
      setLoadedSrc(source.src);
    };
    (element.decode ? element.decode() : Promise.resolve()).then(commit, () => {});
  };
  useEffect(() => {
    if (ref.current?.complete && ref.current.naturalWidth) register(ref.current);
    // Registration belongs to this exact responsive request and media revision.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source.src, item.mediaId, item.image?.url]);
  // Native img preserves the bounded OSS srcset without a second image encoder.
  // eslint-disable-next-line @next/next/no-img-element
  const image = <img {...props} {...source} sizes={props.sizes ?? (boxWidth ? `${Math.ceil(boxWidth)}px` : undefined)} ref={ref} alt={alt ?? item.caption ?? item.title} referrerPolicy="no-referrer" decoding="async" loading={inGallery ? "lazy" : "eager"} onLoad={event => { register(event.currentTarget); onLoad?.(event); }} onError={event => { setFailed(true); onError?.(event); }} />;
  if (!inGallery) return image;
  return <span className={`journey-gallery-image${loadedSrc === source.src ? " is-loaded" : ""}`}><span className="journey-gallery-image-preview" aria-hidden="true" style={item.previewDataUrl ? { backgroundImage: `url("${item.previewDataUrl}")` } : undefined}/>{image}{failed ? <span className="journey-gallery-image-error" role="status">{item.locale === "zh" ? "图片暂不可用" : "Image unavailable"}</span> : null}</span>;
}
