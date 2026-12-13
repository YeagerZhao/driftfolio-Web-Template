"use client";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Lightbox, { ImageSlide, type ControllerRef, type Plugin, type Render, type RenderSlideProps, type Slide, type ZoomRef } from "yet-another-react-lightbox";
import Inline from "yet-another-react-lightbox/plugins/inline";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import Video from "yet-another-react-lightbox/plugins/video";
import "yet-another-react-lightbox/styles.css";
import type { Locale } from "@/types";
import type { GalleryMediaItem, GalleryMediaLocation } from "@/types/journey-gallery";
import { ossDisplaySource } from "@/lib/oss-image";
import { EMPTY_POSTER, loadGalleryMetadata } from "./GalleryImage";
import { galleryViewerSequence } from "./gallery-state";
import type { GalleryViewerWindow } from "./gallery-viewer-cache";
import { decodeJourneyImage, getDecodedJourneyImage, journeyDisplayTarget, journeyImageKey } from "./gallery-decoded-images";
import { preloadJourneyNeighborhood } from "./gallery-image-preload";
import "./journey-viewer.css";

declare module "yet-another-react-lightbox" {
  interface SlideTypes {
    "journey-embed": { type: "journey-embed"; item: GalleryMediaItem };
    "journey-original-only": { type: "journey-original-only"; item: GalleryMediaItem };
    "journey-pending": { type: "journey-pending"; mediaId: string };
    "journey-slot": { type: "journey-slot"; position: number; scopeKey: string };
    "journey-image": { type: "journey-image"; item: GalleryMediaItem; previewOnly: boolean; originalUrl?: string };
  }
}
type SlotValue = GalleryMediaItem | { mediaId: string } | null;
type ViewerRegistry = { slots: readonly SlotValue[]; layer: "detail" | "viewer"; originalId: string | null; dimensions: Record<string, { width: number; height: number }> };
const SlotRegistry = createContext<ViewerRegistry>({ slots: [], layer: "detail", originalId: null, dimensions: {} });

function SlotContent({ slide, offset, rect, render }: RenderSlideProps & { render: Render["slide"] }) {
  const registry = useContext(SlotRegistry);
  if (slide.type !== "journey-slot") return render?.({ slide, offset, rect });
  const value = registry.slots[slide.position];
  const item = value && "kind" in value && value.image && registry.dimensions[value.mediaId] ? { ...value, image: { ...value.image, ...registry.dimensions[value.mediaId] } } : value;
  let resolved: Slide;
  if (!item || !("kind" in item)) resolved = { type: "journey-pending", mediaId: item?.mediaId || "" };
  else if (item.kind === "video" && offset === 0) {
    resolved = item.video?.provider === "file" ? { type: "video", width: item.video.media.width || undefined, height: item.video.media.height || undefined, poster: item.image ? ossDisplaySource(item.image.url, "grid", { width: item.image.width, height: item.image.height }).src : undefined, sources: [{ src: item.video.media.url, type: item.video.media.mimeType || "video/mp4" }], preload: "none", autoPlay: false } : { type: "journey-embed", item };
  } else if (item.image) {
    resolved = { type: "journey-image", item, previewOnly: offset !== 0 || item.kind === "video", originalUrl: offset === 0 && item.kind === "image" && registry.layer === "viewer" && registry.originalId === item.mediaId ? item.image.url : undefined };
  } else resolved = { type: "journey-original-only", item };
  return render?.({ slide: resolved, offset, rect });
}

// Resolve immutable positional slots at render time, through the official Zoom
// and Video renderers. DTO fills and image upgrades never change carousel keys.
const ResolveSlots: Plugin = ({ augment }) => augment(({ render, ...rest }) => ({ ...rest, render: { ...render, slide: props => <SlotContent {...props} render={render.slide}/> } }));
// Keep Zoom gestures while removing the library toolbar module entirely.
const WithoutToolbar: Plugin = ({ remove }) => remove("toolbar");
const plugins = [Inline, Zoom, Video, ResolveSlots, WithoutToolbar];
type ReadyFrame = { mediaKey: string; src: string; width: number; height: number };

/** Only loading is customized; layout, carousel motion and pinch stay in YARL. */
export function JourneyProgressiveImage({ item, previewOnly, originalUrl, layer, rect, offset, onClick, onReady }: {
  item: GalleryMediaItem; previewOnly: boolean; originalUrl?: string; layer: "detail" | "viewer";
  rect: { width: number; height: number }; offset: number; onClick: () => void;
  onReady?: (frame: ReadyFrame) => void;
}) {
  const image = item.image!;
  const width = image.width || rect.width, height = image.height || rect.height;
  const preview = ossDisplaySource(image.url, "grid", { width: image.width, height: image.height, displayWidth: Math.min(rect.width, 960), displayHeight: Math.min(rect.height, 640), dpr: 1 });
  const key = journeyImageKey(item);
  const latestItem = useRef(item); latestItem.current = item;
  const fallback = { key, src: item.previewDataUrl || EMPTY_POSTER, rank: 0, pixels: 0 };
  const cached = getDecodedJourneyImage(item);
  const [displayed, setDisplayed] = useState(() => cached ? { key, ...cached } : fallback);
  const own = displayed.key === key ? displayed : fallback;
  const visible = cached && (cached.rank > own.rank || cached.rank === own.rank && cached.pixels > own.pixels) ? { key, ...cached } : own;
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  // An early pinch does not cancel an in-flight bounded L image: establish
  // that stage first, then keep it visible while the explicitly requested raw
  // image decodes. Neighbors request S, but may reuse an already decoded M/L.
  const loadOriginal = Boolean(originalUrl && visible.rank >= 3);
  const target = loadOriginal ? { src: originalUrl!, rank: 4 as const, pixels: width * height }
    : previewOnly ? { src: preview.src, rank: 1 as const, pixels: preview.width && preview.height ? preview.width * preview.height : 1_500_000 }
      : journeyDisplayTarget(item, layer === "viewer" ? "viewer" : "detail", rect);
  const { src: targetSrc, rank: targetRank, pixels: targetPixels } = target;
  useEffect(() => {
    if (visible.src === targetSrc || visible.rank > targetRank || visible.rank === targetRank && visible.pixels >= targetPixels) return;
    const controller = new AbortController();
    decodeJourneyImage(latestItem.current, { src: targetSrc, rank: targetRank, pixels: targetPixels }, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      setDisplayed(previous => previous.key === key && (previous.rank > value.rank || previous.rank === value.rank && previous.pixels > value.pixels) ? previous : { key, ...value });
      setFailedSource(null);
    }, error => { if (!controller.signal.aborted && error.name !== "AbortError") setFailedSource(targetSrc); });
    return () => controller.abort();
  }, [key, targetSrc, targetRank, targetPixels, visible.src, visible.rank, visible.pixels, retry]);
  const fit = Math.min(rect.width / width, rect.height / height, 1);
  return <><ImageSlide slide={{ src: visible.src, width, height, alt: item.caption || item.title }} offset={offset} rect={rect} render={{ iconLoading: () => null }} imageFit="contain" imageProps={{ referrerPolicy: "no-referrer", draggable: false }} onLoad={element => { if (offset === 0 && visible.rank > 0) onReady?.({ mediaKey: key, src: element.currentSrc || element.src, width, height }); }} onClick={offset === 0 ? onClick : undefined} style={{ width: width * fit, height: height * fit }}/>
    {offset === 0 && failedSource === target.src && <button className="journey-viewer-image-retry" type="button" onClick={event => { event.stopPropagation(); setFailedSource(null); setRetry(value => value + 1); }}>{item.locale === "en" ? target.rank === 4 ? "Retry original image" : "Retry preview" : target.rank === 4 ? "重新载入原图" : "重新载入预览"}</button>}
  </>;
}
function videoLinks(item: GalleryMediaItem) {
  const video = item.video;
  if (!video) return { embed: null, watch: null };
  if (video.provider === "bilibili") {
    const params = new URLSearchParams({ autoplay: "0", high_quality: "1", danmaku: "0", page: String(video.page) });
    params.set(video.videoId.startsWith("BV") ? "bvid" : "aid", video.videoId.replace(/^av/i, ""));
    return { embed: `https://player.bilibili.com/player.html?${params}`, watch: `https://www.bilibili.com/video/${video.videoId}?p=${video.page}` };
  }
  if (video.provider === "youtube") return { embed: `https://www.youtube.com/embed/${video.videoId}`, watch: `https://www.youtube.com/watch?v=${video.videoId}` };
  return { embed: null, watch: video.provider === "file" ? video.media.url : video.url };
}
function EmbeddedVideo({ item }: { item: GalleryMediaItem }) {
  const links = videoLinks(item);
  return links.embed ? <iframe className="journey-viewer-embed" src={links.embed} title={item.title} allow="fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/> : <a href={links.watch || undefined} target="_blank" rel="noopener noreferrer">{item.locale === "en" ? "Watch on the original platform" : "在原平台观看"}</a>;
}

export default function JourneyViewer({ lang, location, layer, window: viewerWindow, pending = false, detailsPending, onLayer, onClose, onSelect }: {
  lang: Locale; location: GalleryMediaLocation; layer: "detail" | "viewer";
  window?: GalleryViewerWindow;
  pending?: boolean;
  detailsPending?: boolean;
  onLayer: (layer: "detail" | "viewer") => void; onClose: () => void; onSelect: (id: string) => void;
}) {
  const en = lang === "en";
  const fallbackSequence = useMemo(() => galleryViewerSequence(location, layer === "viewer"), [location, layer]);
  const slots = viewerWindow?.slots || fallbackSequence;
  const slotCount = slots.length;
  const desiredIndex = viewerWindow?.index ?? Math.max(0, slots.findIndex(value => value?.mediaId === location.item.mediaId));
  const selected = slots[desiredIndex];
  const metadataPending = pending || Boolean(viewerWindow && (!selected || !("kind" in selected)));
  const infoPending = detailsPending ?? metadataPending;
  const changingScope = pending && !viewerWindow;
  const item = selected && "kind" in selected ? selected : location.item;
  const sequenceKey = viewerWindow?.key || JSON.stringify([location.scope, location.page.query.kind]);
  const lightboxKey = sequenceKey;
  const dialog = useRef<HTMLDialogElement>(null), closeButton = useRef<HTMLButtonElement>(null), media = useRef<HTMLDivElement>(null);
  const controller = useRef<ControllerRef>(null);
  const zoomController = useRef<ZoomRef>(null);
  const cursor = useRef(desiredIndex), lastNotified = useRef<string | null>(null);
  const initial = useRef({ key: lightboxKey, index: desiredIndex });
  if (initial.current.key !== lightboxKey) { initial.current = { key: lightboxKey, index: desiredIndex }; cursor.current = desiredIndex; }
  const backgroundGesture = useRef<{ x: number; y: number; moved: boolean; target: EventTarget | null } | null>(null);
  const activePointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchIntent = useRef<{ start: number; last: number } | null>(null);
  const [box, setBox] = useState<{ width: number; height: number; layer: "detail" | "viewer" } | null>(null);
  const [dimensions, setDimensions] = useState<Record<string, { width: number; height: number }>>({});
  const [originalId, setOriginalId] = useState<string | null>(null);
  const [readyFrame, setReadyFrame] = useState<(ReadyFrame & { scope: string }) | null>(null);
  const frameScope = useRef(lightboxKey); frameScope.current = lightboxKey;
  const rememberFrame = useCallback((frame: ReadyFrame) => {
    if (frameScope.current !== lightboxKey) return;
    setReadyFrame(previous => previous?.scope === lightboxKey && previous.mediaKey === frame.mediaKey && previous.src === frame.src ? previous : { ...frame, scope: lightboxKey });
  }, [lightboxKey]);
  const retainedFrame = readyFrame?.mediaKey === journeyImageKey(item) && readyFrame.scope !== lightboxKey ? readyFrame : null;
  const zoomIntent = useRef<{ mediaId: string; at: number; kind: "wheel" | "pinch" } | null>(null);
  const previousZoom = useRef(1);
  const current = useRef({ layer, onLayer, onClose }); current.current = { layer, onLayer, onClose };
  const updateBox = useCallback((rect: { width: number; height: number }, mode: "detail" | "viewer") => {
    const width = Math.max(1, rect.width), height = Math.max(1, rect.height);
    setBox(previous => previous?.width === width && previous.height === height && previous.layer === mode ? previous : { width, height, layer: mode });
  }, []);
  const closeLayer = () => current.current.layer === "viewer" ? current.current.onLayer("detail") : current.current.onClose();
  useEffect(() => {
    const element = dialog.current; if (!element) return;
    const previousOverflow = document.body.style.overflow;
    const previousGutter = document.documentElement.style.scrollbarGutter;
    document.documentElement.style.scrollbarGutter = "stable";
    element.showModal(); document.body.style.overflow = "hidden"; closeButton.current?.focus({ preventScroll: true });
    return () => { element.close(); document.body.style.overflow = previousOverflow; document.documentElement.style.scrollbarGutter = previousGutter; };
  }, []);
  useEffect(() => {
    const element = media.current; if (!element) return;
    const update = () => updateBox(element.getBoundingClientRect(), current.current.layer);
    update(); const observer = new ResizeObserver(update); observer.observe(element); return () => observer.disconnect();
  }, [updateBox]);
  useLayoutEffect(() => {
    const rect = media.current?.getBoundingClientRect();
    if (rect && dialog.current?.open) updateBox(rect, layer);
  }, [layer, updateBox]);
  useEffect(() => { closeButton.current?.focus({ preventScroll: true }); }, [layer]);
  useEffect(() => {
    if (item.kind !== "image" || item.image?.width && item.image.height) return;
    let disposed = false;
    loadGalleryMetadata(item).then(value => { if (!disposed && value.width && value.height) setDimensions(previous => ({ ...previous, [item.mediaId]: { width: value.width!, height: value.height! } })); }).catch(() => {});
    return () => { disposed = true; };
  }, [item, lang]);
  const neighbors = useMemo(() => {
    if (slotCount < 2) return [];
    return [(desiredIndex + slotCount - 1) % slotCount, (desiredIndex + 1) % slotCount]
      .map(index => slots[index]).filter((value): value is GalleryMediaItem => Boolean(value && "kind" in value));
  }, [slots, desiredIndex, slotCount]);
  useEffect(() => {
    if (!box || box.layer !== layer || metadataPending) return;
    const controller = new AbortController();
    const measured = item.image && dimensions[item.mediaId] ? { ...item, image: { ...item.image, ...dimensions[item.mediaId] } } : item;
    void preloadJourneyNeighborhood(measured, neighbors, layer, box, controller.signal).catch(() => {});
    return () => controller.abort();
  }, [item, neighbors, layer, box, metadataPending, dimensions]);
  // Immutable, absolute positions: metadata and quality changes belong to the
  // renderer context, never the slides/index props that reset YARL animation.
  const slides = useMemo<Slide[]>(() => Array.from({ length: slotCount }, (_, position) => ({ type: "journey-slot", position, scopeKey: sequenceKey })), [slotCount, sequenceKey]);
  const registry = useMemo(() => ({ slots, layer, originalId, dimensions }), [slots, layer, originalId, dimensions]);
  const notifyView = useCallback((index: number) => {
    const moved = cursor.current !== index;
    if (moved) { zoomIntent.current = null; previousZoom.current = 1; setOriginalId(null); }
    cursor.current = index;
    const value = slots[index];
    if (!value || pending && (!viewerWindow || !moved) || layer === "viewer" && "kind" in value && value.kind !== "image") return;
    if (value.mediaId !== item.mediaId && lastNotified.current !== value.mediaId) { lastNotified.current = value.mediaId; onSelect(value.mediaId); }
  }, [slots, viewerWindow, pending, layer, item.mediaId, onSelect]);
  useEffect(() => { notifyView(cursor.current); }, [slots, notifyView]);
  // Custom slots have no native slide.src for Zoom's automatic source reset.
  // Reset through its public ref even when a layer change keeps the same box.
  useLayoutEffect(() => { zoomController.current?.changeZoom(1, true); zoomIntent.current = null; previousZoom.current = 1; setOriginalId(null); lastNotified.current = null; }, [item.mediaId, layer, sequenceKey]);
  useEffect(() => {
    if (!controller.current || desiredIndex === cursor.current || slotCount < 2) return;
    const forward = (desiredIndex - cursor.current + slotCount) % slotCount;
    if (forward <= slotCount / 2) controller.current.next({ count: forward });
    else controller.current.prev({ count: slotCount - forward });
  }, [desiredIndex, sequenceKey, slotCount]);
  const membership = item.memberships[0];
  const title = infoPending ? en ? "Loading…" : "加载中…" : membership ? `${membership.title} - ${item.albumSequence}` : item.title;
  const captured = item.capturedAt || item.capturedDate;
  const previous = () => { if (!changingScope && slotCount > 1) controller.current?.prev(); };
  const next = () => { if (!changingScope && slotCount > 1) controller.current?.next(); };
  return <dialog ref={dialog} className={`journey-viewer journey-viewer--${layer}`} aria-label={title} onCancel={event => { event.preventDefault(); closeLayer(); }} onClick={event => { if (event.target === event.currentTarget) { const rect = event.currentTarget.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeLayer(); } }} onKeyDownCapture={event => {
    if (layer === "detail" && ["ArrowLeft", "ArrowRight"].includes(event.key) && !/INPUT|TEXTAREA|SELECT/.test((event.target as HTMLElement).tagName)) { event.preventDefault(); event.stopPropagation(); if (event.key === "ArrowLeft") previous(); else next(); }
  }}>
    <button ref={closeButton} className="journey-viewer-close" type="button" onClick={closeLayer} aria-label={layer === "viewer" ? en ? "Back to details" : "返回资料" : en ? "Back to gallery" : "返回旅程"}>
      <svg className="journey-viewer-back-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m15 5-7 7 7 7"/></svg>
      <span className="journey-viewer-close-icon" aria-hidden="true">×</span>
    </button>
    {layer === "detail" && <header className="journey-viewer-mobile-header"><h2>{title}</h2></header>}
    <div className="journey-viewer-layout"><div className="journey-viewer-media" ref={media} aria-busy={pending}
      onPointerDownCapture={event => {
        activePointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (activePointers.current.size > 1) {
          if (backgroundGesture.current) backgroundGesture.current.moved = true;
          if (activePointers.current.size === 2) { const [first, second] = [...activePointers.current.values()]; const distance = Math.hypot(second.x - first.x, second.y - first.y); pinchIntent.current = { start: distance, last: distance }; }
          return;
        }
        backgroundGesture.current = event.button === 0 ? { x: event.clientX, y: event.clientY, moved: false, target: event.target } : null;
      }}
      onPointerMoveCapture={event => {
        const gesture = backgroundGesture.current;
        if (gesture && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 6) gesture.moved = true;
        if (activePointers.current.has(event.pointerId)) activePointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (activePointers.current.size === 2 && pinchIntent.current) {
          const [first, second] = [...activePointers.current.values()];
          pinchIntent.current.last = Math.hypot(second.x - first.x, second.y - first.y);
          const value = slots[cursor.current];
          if (!metadataPending && layer === "viewer" && pinchIntent.current.last > pinchIntent.current.start + 2 && value && "kind" in value && value.kind === "image") zoomIntent.current = { mediaId: value.mediaId, at: Date.now(), kind: "pinch" };
          else if (pinchIntent.current.last < pinchIntent.current.start - 2 && zoomIntent.current?.kind === "pinch") zoomIntent.current = null;
        }
      }}
      onPointerUpCapture={event => {
        activePointers.current.delete(event.pointerId);
        if (activePointers.current.size < 2 && pinchIntent.current) { if (pinchIntent.current.last <= pinchIntent.current.start + 2 && zoomIntent.current?.kind === "pinch") zoomIntent.current = null; pinchIntent.current = null; }
        const gesture = backgroundGesture.current;
        if (gesture && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 6) gesture.moved = true;
      }}
      onPointerCancel={event => { activePointers.current.delete(event.pointerId); backgroundGesture.current = null; pinchIntent.current = null; if (zoomIntent.current?.kind === "pinch") zoomIntent.current = null; }}
      onWheelCapture={event => {
        const value = slots[cursor.current];
        if (event.deltaY >= 0) zoomIntent.current = null;
        else if (!metadataPending && layer === "viewer" && value && "kind" in value && value.kind === "image") zoomIntent.current = { mediaId: value.mediaId, at: Date.now(), kind: "wheel" };
      }}
      onClick={event => {
        const gesture = backgroundGesture.current;
        backgroundGesture.current = null;
        if (layer !== "viewer" || !gesture || gesture.moved || gesture.target !== event.target) return;
        const target = event.target;
        // Zoom's full-size slide wrapper includes letterboxing. Only its blank
        // area returns to L2; image clicks, player controls and swipes stay put.
        if (target instanceof Element && !target.closest("img,video,iframe,button,a,input,textarea,select,[role='button']") && (target === event.currentTarget || target.matches(".yarl__root,.yarl__container,.yarl__carousel,.yarl__slide,.yarl__slide_wrapper"))) {
          event.stopPropagation(); onLayer("detail");
        }
      }}>
      {box && <SlotRegistry.Provider value={registry}><Lightbox key={lightboxKey} plugins={plugins} slides={slides} index={initial.current.index}
        carousel={{ preload: 1, finite: false, padding: 0, imageFit: "contain", imageProps: { referrerPolicy: "no-referrer", draggable: false } }}
        inline={{ style: { width: "100%", height: "100%" } }} toolbar={{ buttons: [] }}
        zoom={{ ref: zoomController, supports: ["journey-image"], maxZoom: layer === "viewer" ? 2 : 1, maxZoomPixelRatio: 2, scrollToZoom: layer === "viewer" }}
        video={{ autoPlay: false, preload: "none", controls: true, playsInline: true }}
        controller={{ ref: controller, closeOnEscape: false, closeOnBackdropClick: false, disableSwipeNavigation: changingScope || slotCount < 2 }}
        on={{
          click: () => { if (!metadataPending && layer === "detail" && item.kind === "image") { onLayer("viewer"); } },
          view: ({ index }) => notifyView(index),
          zoom: ({ zoom }) => {
            const intent = zoomIntent.current, value = slots[cursor.current];
            const increasing = zoom > previousZoom.current + 0.001;
            previousZoom.current = zoom;
            if (zoom <= 1.01) { zoomIntent.current = null; setOriginalId(null); return; }
            if (!metadataPending && layer === "viewer" && increasing && zoom > 1.01 && intent && Date.now() - intent.at < 2500 && value && "kind" in value && value.kind === "image" && value.mediaId === intent.mediaId) { zoomIntent.current = null; setOriginalId(value.mediaId); }
          },
        }}
        render={{
          slide: ({ slide, offset, rect }) => slide.type === "journey-image" ? <JourneyProgressiveImage key={slide.item.mediaId} item={slide.item} previewOnly={slide.previewOnly} originalUrl={slide.originalUrl} layer={layer} rect={rect} offset={offset} onReady={rememberFrame} onClick={() => { if (!metadataPending && layer === "detail") onLayer("viewer"); }}/>
            : slide.type === "journey-embed" ? <EmbeddedVideo item={slide.item}/>
            : slide.type === "journey-pending" ? <span className="journey-viewer-preview-unavailable" role="status">{en ? "Loading…" : "加载中…"}</span>
            : slide.type === "journey-original-only" ? <div className="journey-viewer-preview-unavailable"><p>{en ? "Preview unavailable." : "这张照片的预览暂不可用。"}</p>{slide.item.image && <a href={slide.item.image.url} target="_blank" rel="noopener noreferrer">{en ? "View original" : "查看原图"} ↗</a>}</div> : undefined,
          buttonPrev: () => slotCount > 1 ? <button className="yarl__button journey-viewer-prev" type="button" disabled={changingScope} onClick={previous} aria-label={en ? "Previous image" : "上一张"}>‹</button> : null,
          buttonNext: () => slotCount > 1 ? <button className="yarl__button journey-viewer-next" type="button" disabled={changingScope} onClick={next} aria-label={en ? "Next image" : "下一张"}>›</button> : null,
        }}/></SlotRegistry.Provider>}
      {readyFrame && <div className="journey-viewer-retained-frame" data-active={retainedFrame ? "true" : undefined} aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element -- Keep the last painted bitmap across a navigation-scope remount. */}
        <img src={readyFrame.src} width={readyFrame.width} height={readyFrame.height} alt="" draggable={false} referrerPolicy="no-referrer" />
      </div>}
    </div>{layer === "detail" && (infoPending ? <aside className="journey-viewer-info"><p role="status">{en ? "Loading details…" : "正在载入资料…"}</p></aside> : <aside className="journey-viewer-info"><h2>{title}</h2>{item.isFallback && <p className="journey-viewer-fallback">{en ? "Chinese original" : "原文"}</p>}<dl>{captured ? <><dt>{en ? "Captured" : "拍摄时间"}</dt><dd><time dateTime={captured}>{captured.replace("T", " ").replace(/Z$/, " UTC")}</time></dd></> : membership?.date ? <><dt>{en ? "Album date" : "相册日期"}</dt><dd>{membership.date}</dd></> : null}{item.location && <><dt>{en ? "Location" : "地点"}</dt><dd>{item.location}</dd></>}</dl>{item.caption && <p>{item.caption}</p>}{membership?.summary && membership.summary !== item.caption && <p>{membership.summary}</p>}{membership?.feeling && ![item.caption, membership.summary, item.shootingNote].includes(membership.feeling) && <p>{membership.feeling}</p>}{item.shootingNote && item.shootingNote !== item.caption && <p>{item.shootingNote}</p>}{item.exif && Object.keys(item.exif).length > 0 && <dl>{Object.entries(item.exif).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>}{item.kind === "video" && videoLinks(item).watch && <a href={videoLinks(item).watch!} target="_blank" rel="noopener noreferrer">{en ? "Watch on platform" : "在原平台观看"} ↗</a>}</aside>)}</div>
  </dialog>;
}
