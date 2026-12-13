"use client";
import { useEffect, useRef, useState } from "react";
import type { GalleryImageMetadata, GalleryMediaItem } from "@/types/journey-gallery";
import { loadGalleryMetadata } from "./GalleryImage";

/** Unknown dimensions are an explicit entry, never an invented masonry aspect ratio. */
export function PendingMedia({ item, href, onOpen, onDimensions }: { item: GalleryMediaItem; href: string; onOpen: (item: GalleryMediaItem, target: HTMLElement) => void; onDimensions: (id: string, value: GalleryImageMetadata) => void }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const [settled, setSettled] = useState(false);
  const en = item.locale === "en";
  useEffect(() => {
    let disposed = false;
    const load = () => {
      if (!item.image) { setSettled(true); return; }
      loadGalleryMetadata(item).then(value => { if (!disposed) { if (value.width && value.height) onDimensions(item.mediaId, value); setSettled(true); } }).catch(() => { if (!disposed) setSettled(true); });
    };
    if (!ref.current || typeof IntersectionObserver === "undefined") { load(); return () => { disposed = true; }; }
    const observer = new IntersectionObserver(entries => { if (entries.some(value => value.isIntersecting)) { observer.disconnect(); load(); } }, { rootMargin: "240px" });
    observer.observe(ref.current); return () => { disposed = true; observer.disconnect(); };
  }, [item, onDimensions]);
  return <a ref={ref} data-media-id={item.mediaId} data-album-id={item.primaryMembershipId} data-album-ids={item.memberships.map(membership => membership.journeyId).join("|")} className="journey-gallery-pending" href={href} onClick={event => { event.preventDefault(); onOpen(item, event.currentTarget); }}><span aria-hidden="true">{item.kind === "video" ? "▶" : "▧"}</span><strong>{item.title}</strong><span>{settled ? en ? "Dimensions unavailable · open media" : "尺寸待补 · 点击查看" : en ? "Loading dimensions · open media" : "正在载入尺寸 · 点击查看"}</span></a>;
}
