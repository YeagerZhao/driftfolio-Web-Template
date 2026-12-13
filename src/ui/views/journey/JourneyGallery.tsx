"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { MasonryPhotoAlbum, type Photo } from "react-photo-album";
import SSR from "react-photo-album/ssr";
import "react-photo-album/masonry.css";
import type { Locale } from "@/types";
import type { GalleryImageMetadata, GalleryMediaItem, GalleryMediaLocation, GalleryPage, GalleryQuery } from "@/types/journey-gallery";
import { SiteFooter } from "@/ui/components/profile/SiteFooter";
import { IndexHeader } from "@/ui/components/layout/IndexHeader";
import { ossDisplaySource } from "@/lib/oss-image";
import { GalleryImage, EMPTY_POSTER } from "./GalleryImage";
import { appendGalleryItems, galleryColumns, galleryFlowQuery, galleryLayerQuery, galleryNavigationTarget, gallerySearch, isGalleryPanorama, partitionGalleryItems, readGalleryQuery } from "./gallery-state";
import { optimizeGalleryLayout } from "./gallery-layout";
import { GalleryViewerCache, type GalleryViewerWindow } from "./gallery-viewer-cache";
import { PendingMedia } from "./PendingMedia";
import { journeyDetailBox, preloadJourneyImage } from "./gallery-image-preload";
import "./journey-gallery.css";

const JourneyViewer = dynamic(() => import("./JourneyViewer"), { ssr: false });
type GalleryPhoto = Photo & { item: GalleryMediaItem };
type Layer = "detail" | "viewer";
type AnchorRequest = { anchor: string; month: string | null; nonce: number };
export type JourneyGalleryProps = { lang: Locale; initialPage: GalleryPage };

export function JourneyView({ lang, initialPage }: JourneyGalleryProps) {
  const en = lang === "en";
  const [query, setQuery] = useState(() => galleryFlowQuery(initialPage.query));
  const [draft, setDraft] = useState(initialPage.query.q);
  const deferredQuery = useDeferredValue(query);
  const [page, setPage] = useState(initialPage);
  const [items, setItems] = useState(initialPage.items);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [mediaRetry, setMediaRetry] = useState(0);
  const [location, setLocation] = useState<GalleryMediaLocation | null>(null);
  const [locationQuery, setLocationQuery] = useState("");
  const [viewerWindow, setViewerWindow] = useState<GalleryViewerWindow | null>(null);
  const [layer, setLayer] = useState<Layer>("detail");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [active, setActive] = useState({ month: initialPage.items[0]?.groupMonth ?? "", album: initialPage.items[0]?.primaryMembershipId ?? "" });
  const [anchor, setAnchor] = useState<AnchorRequest | null>(null);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const mainRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const triggerMediaId = useRef<string | null>(null);
  const moreRequest = useRef<AbortController | null>(null);
  const hoverRequest = useRef<AbortController | null>(null);
  const moreLock = useRef(false);
  const failureStage = useRef<"query" | "more" | "media">("query");
  const firstQuery = useRef(gallerySearch(galleryFlowQuery(initialPage.query)).toString());
  const restoreFocus = useRef(false);
  const anchorKey = useRef("");
  const anchorNonce = useRef(0);
  const preferredAlbum = useRef<string | null>(null);
  const queryKey = useRef("");
  const flowQueryKey = gallerySearch(query).toString();
  queryKey.current = flowQueryKey;
  const selection = useRef({ id: selectedId, layer });
  selection.current = { id: selectedId, layer };
  const navigation = page.facets.navigation;
  const viewerQueryKey = gallerySearch(galleryLayerQuery(query, layer === "viewer")).toString();
  // Keep mixed and image-only navigation separately for this filter lifetime.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const viewerCaches = useMemo(() => ({ revision: initialPage.revision, values: new Map<string, GalleryViewerCache>() }), [flowQueryKey, mediaRetry, initialPage.revision]);
  const viewerCache = useMemo(() => {
    const cache = viewerCaches.values.get(viewerQueryKey) ?? new GalleryViewerCache();
    viewerCaches.values.set(viewerQueryKey, cache);
    return cache;
  }, [viewerCaches, viewerQueryKey]);
  const cachedLocation = selectedId ? viewerCache.peek(selectedId) : null;
  const displayLocation = cachedLocation || location;
  const activeViewerWindow = location && viewerCache.accepts(location) && viewerWindow?.slots[viewerWindow.index]?.mediaId === selectedId ? viewerWindow
    : cachedLocation ? viewerCache.window(selectedId!) ?? undefined : undefined;
  const detailsPending = !cachedLocation && (locationQuery !== flowQueryKey || location?.item.mediaId !== selectedId);
  const monthLabel = (value: string) => ["unknown", "undated"].includes(value) ? en ? "Undated" : "日期未知" : value.replace("-", " / ");

  const syncUrl = useCallback(() => {
    const url = new URL(window.location.href);
    const params = url.searchParams;
    if (selection.current.layer === "viewer" && params.get("view") === "detail" && selection.current.id && window.history.state?.journeyGalleryLayer === "detail") {
      params.set("media", selection.current.id);
      window.history.replaceState(window.history.state, "", url);
    }
    if (selection.current.id && !params.get("media")) restoreFocus.current = true;
    // Existing shared URLs become positions in one gallery, never album/month filters.
    const requested = params.get("anchor") || params.get("albumId") || params.get("album") || (params.get("month") ? "month:" + params.get("month") : "");
    const at = params.get("at");
    const key = requested + "|" + (at ?? "");
    if (key !== anchorKey.current) {
      anchorKey.current = key;
      setAnchor(requested ? { anchor: requested, month: at, nonce: ++anchorNonce.current } : null);
    }
    if (requested && !params.has("anchor")) params.set("anchor", requested);
    for (const key of ["albumId", "album", "month", "cursor"]) params.delete(key);
    window.history.replaceState(window.history.state, "", url);
    setQuery(previous => {
      const next = galleryFlowQuery(readGalleryQuery(params.toString(), previous));
      return gallerySearch(next).toString() === gallerySearch(previous).toString() ? previous : next;
    });
    setDraft(params.get("q") || "");
    setSelectedId(params.get("media"));
    setLayer(params.get("view") === "viewer" ? "viewer" : "detail");
  }, []);
  useEffect(() => {
    syncUrl();
    window.addEventListener("popstate", syncUrl);
    return () => window.removeEventListener("popstate", syncUrl);
  }, [syncUrl]);

  const clearAnchor = useCallback(() => {
    setAnchor(null); anchorKey.current = "|";
    preferredAlbum.current = null;
    const url = new URL(window.location.href);
    url.searchParams.delete("anchor"); url.searchParams.delete("at");
    window.history.replaceState(window.history.state, "", url);
  }, []);
  const changeKind = (kind: GalleryQuery["kind"]) => {
    clearAnchor(); setQuery(previous => ({ ...previous, kind, cursor: null }));
  };
  const changeDraft = (value: string) => { clearAnchor(); setDraft(value); };
  useEffect(() => {
    const timer = setTimeout(() => setQuery(previous => previous.q === draft ? previous : { ...previous, q: draft, cursor: null }), 250);
    return () => clearTimeout(timer);
  }, [draft]);
  useEffect(() => () => { moreRequest.current?.abort(); moreLock.current = false; }, [query]);
  useEffect(() => () => hoverRequest.current?.abort(), [query]);
  const preloadHovered = (item: GalleryMediaItem, pointerType: string) => {
    if (pointerType !== "mouse" || item.kind !== "image") return;
    hoverRequest.current?.abort();
    const controller = new AbortController(); hoverRequest.current = controller;
    void preloadJourneyImage(item, "detail", journeyDetailBox(), controller.signal).catch(() => {});
  };

  const requestPage = useCallback(async (next: GalleryQuery, signal?: AbortSignal) => {
    const response = await fetch("/api/content/journey-media?" + gallerySearch(next), { signal });
    if (!response.ok) throw new Error(en ? "Unable to load images. Try again." : "影像暂时无法加载，请重试。");
    return await response.json() as GalleryPage;
  }, [en]);
  useEffect(() => {
    const key = gallerySearch(deferredQuery).toString();
    if (firstQuery.current === key && retry === 0) { firstQuery.current = ""; return; }
    const controller = new AbortController();
    const expected = key;
    moreRequest.current?.abort(); moreLock.current = false;
    setBusy(true); setError("");
    requestPage({ ...deferredQuery, cursor: null }, controller.signal).then(next => {
      if (controller.signal.aborted || expected !== queryKey.current) return;
      setPage(next); setItems(next.items);
      const url = new URL(window.location.href);
      for (const key of ["q", "kind"] as const) {
        const value = deferredQuery[key];
        if (value && !(key === "kind" && value === "all")) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      }
      window.history.replaceState(window.history.state, "", url);
    }).catch(reason => { if (!controller.signal.aborted) { failureStage.current = "query"; setError(reason.message); } })
      .finally(() => { if (!controller.signal.aborted && expected === queryKey.current) setBusy(false); });
    return () => controller.abort();
  }, [deferredQuery, requestPage, retry]);

  const loadMore = useCallback(async () => {
    if (!page.page.nextCursor || busy || moreLock.current || error || query !== deferredQuery) return;
    moreLock.current = true; setBusy(true);
    const controller = new AbortController(); moreRequest.current = controller;
    const expected = queryKey.current;
    try {
      const next = await requestPage({ ...query, cursor: page.page.nextCursor }, controller.signal);
      if (controller.signal.aborted || expected !== queryKey.current) return;
      setPage(next); setItems(previous => appendGalleryItems(previous, next.items));
    } catch (reason) {
      if (!controller.signal.aborted) { failureStage.current = "more"; setError(reason instanceof Error ? reason.message : "Unable to load images"); }
    } finally {
      if (moreRequest.current === controller) {
        moreLock.current = false;
        if (!controller.signal.aborted) setBusy(false);
      }
    }
  }, [page.page.nextCursor, busy, error, query, deferredQuery, requestPage]);
  useEffect(() => {
    const target = sentinelRef.current;
    if (!target || !page.page.hasMore || selectedId || error) return;
    if (typeof IntersectionObserver === "undefined") {
      const check = () => { if (target.getBoundingClientRect().top < window.innerHeight + 900) void loadMore(); };
      window.addEventListener("scroll", check, { passive: true }); check();
      return () => window.removeEventListener("scroll", check);
    }
    const observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) void loadMore(); }, { rootMargin: "900px 0px" });
    observer.observe(target);
    return () => observer.disconnect();
  }, [loadMore, page.page.hasMore, selectedId, error]);

  const findVisibleMedia = useCallback((id: string) => Array.from(mainRef.current?.querySelectorAll<HTMLElement>("[data-media-id]") ?? []).find(element => element.dataset.mediaId === id && element.getClientRects().length > 0), []);
  const navigateTo = (value: string, month: string | null) => {
    const url = new URL(window.location.href);
    url.searchParams.set("anchor", value);
    if (month) url.searchParams.set("at", month); else url.searchParams.delete("at");
    window.history.replaceState(window.history.state, "", url);
    anchorKey.current = value + "|" + (month ?? "");
    setAnchor({ anchor: value, month, nonce: ++anchorNonce.current });
    setDirectoryOpen(false); setError("");
  };
  useEffect(() => {
    if (!anchor || busy || selectedId || error || query !== deferredQuery) return;
    const id = galleryNavigationTarget(navigation, anchor.anchor, anchor.month);
    if (!id) { setAnchor(null); return; }
    preferredAlbum.current = anchor.anchor.startsWith("month:") ? null : navigation.flatMap(month => month.albums).find(album => album.id === anchor.anchor || album.slug === anchor.anchor)?.id ?? null;
    const target = findVisibleMedia(id);
    if (target) {
      let second = 0;
      const frame = requestAnimationFrame(() => { second = requestAnimationFrame(() => {
        findVisibleMedia(id)?.scrollIntoView({ block: "start", behavior: "auto" });
        setAnchor(null);
      }); });
      return () => { cancelAnimationFrame(frame); if (second) cancelAnimationFrame(second); };
    }
    if (page.page.hasMore) void loadMore();
    else setAnchor(null);
  }, [anchor, navigation, busy, items, page.page.hasMore, loadMore, findVisibleMedia, selectedId, error, query, deferredQuery]);

  useEffect(() => {
    if (!selectedId) { setLocation(null); setViewerWindow(null); return; }
    const controller = new AbortController(); setError("");
    const sourceQuery = queryKey.current;
    const requestLocation = async (id: string) => {
      const response = await fetch("/api/content/journey-media/" + encodeURIComponent(id) + "?" + viewerQueryKey, { signal: controller.signal });
      if (!response.ok) throw new Error(en ? "This image is unavailable." : "这张影像暂不可用。");
      return await response.json() as GalleryMediaLocation;
    };
    const prefetchNeighbors = () => {
      // This locator prepares DTOs only. The viewer separately warms its
      // immediate image neighbors; never recursively walk an entire month.
      for (const id of viewerCache.missingNeighbors(selectedId)) {
        void requestLocation(id).then(value => {
          if (controller.signal.aborted || !viewerCache.accepts(value)) return;
          viewerCache.remember(value);
          setViewerWindow(viewerCache.window(selectedId));
        }).catch(() => { /* A later deliberate selection can retry a missing neighbor. */ });
      }
    };
    const cached = viewerCache.peek(selectedId);
    setViewerWindow(viewerCache.window(selectedId));
    if (cached) {
      setLocation(cached); setLocationQuery(sourceQuery);
      prefetchNeighbors();
    } else {
      void requestLocation(selectedId).then(value => {
        if (controller.signal.aborted) return;
        viewerCache.remember(value);
        if (viewerCaches.revision !== value.scope.revision) {
          viewerCaches.values.clear(); viewerCaches.values.set(viewerQueryKey, viewerCache);
          viewerCaches.revision = value.scope.revision;
        }
        setLocation(value); setLocationQuery(sourceQuery);
        setViewerWindow(viewerCache.window(selectedId));
        prefetchNeighbors();
      }).catch(reason => {
        if (!controller.signal.aborted) { failureStage.current = "media"; setLocation(null); setViewerWindow(null); setError(reason.message); }
      });
    }
    return () => controller.abort();
  }, [selectedId, viewerQueryKey, viewerCache, viewerCaches, en]);
  const changeMedia = useCallback((id: string, mode: Layer, push = false) => {
    const url = new URL(window.location.href); url.searchParams.set("media", id); url.searchParams.set("view", mode);
    const state = { ...window.history.state, journeyGalleryLayer: mode, journeyGalleryManaged: push || window.history.state?.journeyGalleryManaged === true };
    if (push) window.history.pushState(state, "", url); else window.history.replaceState(state, "", url);
    setSelectedId(id); setLayer(mode);
  }, []);
  const open = useCallback((item: GalleryMediaItem, target: HTMLElement) => {
    trigger.current = target; triggerMediaId.current = item.mediaId; changeMedia(item.mediaId, "detail", true);
  }, [changeMedia]);
  const close = useCallback(() => {
    restoreFocus.current = true;
    if (window.history.state?.journeyGalleryManaged) { window.history.back(); return; }
    const url = new URL(window.location.href); url.searchParams.delete("media"); url.searchParams.delete("view");
    const state = { ...window.history.state }; delete state.journeyGalleryLayer; delete state.journeyGalleryManaged;
    window.history.replaceState(state, "", url); setSelectedId(null); setLocation(null);
  }, []);
  const changeLayer = useCallback((mode: Layer) => {
    if (!selectedId) return;
    if (mode === "detail" && window.history.state?.journeyGalleryLayer === "viewer" && window.history.state?.journeyGalleryManaged) window.history.back();
    else changeMedia(selectedId, mode, mode === "viewer");
  }, [selectedId, changeMedia]);
  useEffect(() => {
    if (selectedId || !restoreFocus.current) return;
    restoreFocus.current = false;
    const target = trigger.current?.isConnected ? trigger.current : (triggerMediaId.current ? findVisibleMedia(triggerMediaId.current) : null) || mainRef.current?.querySelector<HTMLElement>("h1");
    if (target) { if (target.tagName === "H1") target.tabIndex = -1; target.focus({ preventScroll: true }); }
  }, [selectedId, findVisibleMedia]);
  const updateDimensions = useCallback((id: string, dimensions: GalleryImageMetadata) => setItems(previous => previous.map(item => item.mediaId === id && item.image && (!item.image.width || !item.image.height) ? { ...item, image: { ...item.image, width: dimensions.width, height: dimensions.height } } : item)), []);
  const groups = useMemo(() => Array.from(new Set(items.map(item => item.groupMonth))).map(month => {
    const partition = partitionGalleryItems(items.filter(item => item.groupMonth === month));
    const photos = partition.ready.map(item => ({
      src: item.image ? ossDisplaySource(item.image.url, isGalleryPanorama(item) ? "panorama" : "grid", { width: item.image.width, height: item.image.height }).src : EMPTY_POSTER,
      width: item.image!.width!, height: item.image!.height!, alt: item.caption || item.title,
      label: (item.kind === "video" ? en ? "Open video: " : "打开视频：" : en ? "Open photo: " : "打开照片：") + (item.memberships[0]?.title || item.title) + " - " + item.albumSequence,
      key: item.mediaId, href: "?" + gallerySearch(query, { media: item.mediaId, view: "detail" }), item,
    } satisfies GalleryPhoto));
    return { month, photos, pending: partition.pending };
  }), [items, query, en]);

  useEffect(() => {
    const root = mainRef.current; if (!root) return; let frame = 0;
    const update = () => {
      frame = 0;
      const sections = Array.from(root.querySelectorAll<HTMLElement>("[data-gallery-month]"));
      let current = sections[0];
      for (const section of sections) { if (section.getBoundingClientRect().top > 150) break; current = section; }
      if (!current) return;
      const candidates = Array.from(current.querySelectorAll<HTMLElement>("[data-media-id][data-album-id]")).filter(element => {
        const rect = element.getBoundingClientRect(); return rect.width > 0 && rect.bottom > 150;
      });
      candidates.sort((a, b) => Math.abs(a.getBoundingClientRect().top - 150) - Math.abs(b.getBoundingClientRect().top - 150));
      const candidate = candidates[0];
      const memberships = candidate?.dataset.albumIds?.split("|") ?? [];
      const next = { month: current.dataset.galleryMonth!, album: preferredAlbum.current && memberships.includes(preferredAlbum.current) ? preferredAlbum.current : candidate?.dataset.albumId || "" };
      setActive(previous => previous.month === next.month && previous.album === next.album ? previous : next);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    window.addEventListener("scroll", schedule, { passive: true }); window.addEventListener("resize", schedule); schedule();
    return () => { if (frame) cancelAnimationFrame(frame); window.removeEventListener("scroll", schedule); window.removeEventListener("resize", schedule); };
  }, [groups]);
  useEffect(() => {
    const rail = railRef.current;
    if (!rail || window.matchMedia("(max-width: 600px)").matches) return;
    const current = Array.from(rail.querySelectorAll<HTMLElement>("[data-nav-album]")).find(element => element.dataset.navMonth === active.month && element.dataset.navAlbum === active.album)
      || Array.from(rail.querySelectorAll<HTMLElement>("[data-nav-month]")).find(element => element.dataset.navMonth === active.month);
    if (!current) return;
    const bounds = rail.getBoundingClientRect(), rect = current.getBoundingClientRect();
    if (rect.top < bounds.top + 12) rail.scrollTop -= bounds.top + 12 - rect.top;
    else if (rect.bottom > bounds.bottom - 12) rail.scrollTop += rect.bottom - bounds.bottom + 12;
  }, [active]);

  return <div className="journey-gallery-page" ref={mainRef}>
    <div className="coast-container journey-gallery-wrap">
      <IndexHeader art="journey" title="My Journey" description={en ? "Photos, videos and notes, grouped by month." : "按月份浏览照片、视频与记录。"} query={draft} onQuery={changeDraft} placeholder={en ? "Search places, titles or dates" : "搜索地点、标题或年月"} clearLabel={en ? "Clear search" : "清空搜索"} count={<>{page.page.total} {en ? "images and videos" : "条影像"}</>}/>
      <div className="journey-gallery-filters">
        <div className="journey-gallery-kinds" role="group" aria-label={en ? "Media type" : "影像类型"}>
          {(["all", "image", "video"] as const).map(kind => <button key={kind} type="button" aria-pressed={query.kind === kind} onClick={() => changeKind(kind)}>{kind === "all" ? en ? "All media" : "全部影像" : kind === "image" ? en ? "Photos" : "照片" : en ? "Videos" : "视频"}</button>)}
        </div>
        {(query.q || query.kind !== "all") && <button className="journey-gallery-reset" type="button" onClick={() => { clearAnchor(); setDraft(""); setQuery(previous => ({ ...previous, q: "", kind: "all" })); }}>{en ? "Clear filters" : "清空筛选"}</button>}
        {anchor && <span className="journey-gallery-positioning" role="status">{en ? "Locating in the gallery…" : "正在定位影像…"}</span>}
      </div>
      <div className="journey-gallery-layout">
        <nav className={"journey-gallery-directory" + (directoryOpen ? " is-open" : "")} aria-label={en ? "Months and albums" : "月份与相册目录"}>
          <button className="journey-gallery-directory-toggle" type="button" aria-expanded={directoryOpen} aria-controls="journey-gallery-tree" onClick={() => setDirectoryOpen(value => !value)}><span>{en ? "Browse the journey" : "浏览旅程"}</span><span>{monthLabel(active.month)} <span aria-hidden="true">{directoryOpen ? "−" : "+"}</span></span></button>
          <div className="journey-gallery-tree" id="journey-gallery-tree" ref={railRef} tabIndex={0}>
            {navigation.map(month => <div className="journey-gallery-tree-month" key={month.key}>
              <a href={"?" + gallerySearch(query, { anchor: "month:" + month.key })} data-nav-month={month.key} aria-current={active.month === month.key ? "location" : undefined} onClick={event => { event.preventDefault(); navigateTo("month:" + month.key, null); }}>{monthLabel(month.key)}</a>
              <ul>{month.albums.map(album => <li key={album.id}><a href={"?" + gallerySearch(query, { anchor: album.id, at: month.key })} data-nav-month={month.key} data-nav-album={album.id} aria-current={active.month === month.key && active.album === album.id ? "location" : undefined} onClick={event => { event.preventDefault(); navigateTo(album.id, month.key); }}>{album.title}</a></li>)}</ul>
            </div>)}
          </div>
        </nav>
        <div className="journey-gallery-groups" aria-busy={busy}>
          {groups.map(group => <section className="journey-gallery-month" id={"gallery-month-" + group.month} data-gallery-month={group.month} key={group.month}>
            <h2>{monthLabel(group.month)}</h2>
            {group.photos.length > 0 && <SSR breakpoints={[300, 600, 900, 1360]}><MasonryPhotoAlbum<GalleryPhoto> photos={group.photos} columns={galleryColumns} spacing={width => width < 600 ? 6 : width < 900 ? 12 : 18}
              render={containerWidth => {
                const width = containerWidth ?? 300, spacing = width < 600 ? 6 : width < 900 ? 12 : 18;
                const complete = group.pending.length === 0 && items.filter(item => item.groupMonth === group.month).length >= (navigation.find(month => month.key === group.month)?.count ?? Infinity);
                const plan = optimizeGalleryLayout(group.photos, { containerWidth: width, columns: galleryColumns(width), spacing, complete, isPanorama: photo => isGalleryPanorama(photo.item), getKey: photo => photo.item.mediaId });
                return { container: props => <div ref={props.ref} style={props.style} className="journey-gallery-flow" role="group" aria-label={monthLabel(group.month)} data-seam-before={plan.metrics.before.rangeSum.toFixed(2)} data-seam-after={plan.metrics.after.rangeSum.toFixed(2)}>
                  {plan.runs.map(run => <div className={"journey-gallery-run" + (run.panorama ? " journey-gallery-run--panorama" : "")} key={run.photos[0].key} data-panorama-shift={run.panorama ? plan.metrics.decisions.find(decision => decision.key === run.photos[0].item.mediaId)?.shift : undefined}><MasonryPhotoAlbum<GalleryPhoto> photos={run.photos} defaultContainerWidth={width} breakpoints={[300, 600, 900, 1360]} columns={run.panorama ? 1 : galleryColumns} spacing={spacing}
                    componentsProps={{ link: ({ photo }) => ({ className: "journey-gallery-item", "data-media-id": photo.item.mediaId, "data-album-id": photo.item.primaryMembershipId, "data-album-ids": photo.item.memberships.map(membership => membership.journeyId).join("|"), onPointerEnter: event => preloadHovered(photo.item, event.pointerType) }) }}
                    onClick={({ event, photo }) => { event.preventDefault(); open(photo.item, event.currentTarget as HTMLElement); }}
                    render={{ image: (props, context) => <GalleryImage {...props} item={context.photo.item} tier={run.panorama ? "panorama" : "grid"} boxWidth={context.width} boxHeight={context.height} sizes={Math.ceil(context.width) + "px"} onDimensions={updateDimensions}/>, extras: (_props, { photo }) => <><span className="journey-gallery-caption"><span>{photo.item.memberships[0]?.title || photo.item.title}</span><small>{String(photo.item.albumSequence).padStart(2, "0")}</small></span>{photo.item.kind === "video" && <span className="journey-gallery-video-mark" aria-hidden="true">▶</span>}</> }}
                  /></div>)}
                </div> };
              }}
            /></SSR>}
            {group.pending.length > 0 && <div className="journey-gallery-pending-list">{group.pending.map(item => <PendingMedia key={item.mediaId} item={item} href={"?" + gallerySearch(query, { media: item.mediaId, view: "detail" })} onOpen={open} onDimensions={updateDimensions}/>)}</div>}
          </section>)}
          {!items.length && !busy && !error && <p className="journey-gallery-empty">{en ? "No matching images or videos." : "没有找到相关照片或视频。"}</p>}
          {busy && <div className="journey-gallery-skeletons" aria-hidden="true">{[0, 1, 2].map(value => <div key={value}/>)}</div>}
          {error && <p role="alert" className="journey-gallery-error">{error} {selectedId && <button type="button" onClick={close}>{en ? "Close media" : "关闭影像"}</button>} <button type="button" onClick={() => { setError(""); if (failureStage.current === "media") setMediaRetry(value => value + 1); else if (failureStage.current === "query") setRetry(value => value + 1); }}>{en ? "Retry" : "重试"}</button></p>}
          {page.page.hasMore && !error && <button type="button" className="button journey-gallery-load-more" disabled={busy || query !== deferredQuery} onClick={() => void loadMore()}>{busy ? en ? "Loading…" : "正在加载…" : en ? "Load more" : "加载更多"}</button>}
          {selectedId && !displayLocation && !error && <p role="status" className="journey-gallery-opening">{en ? "Opening media…" : "正在打开影像…"} <button type="button" onClick={close}>{en ? "Cancel" : "取消"}</button></p>}
          <div className="journey-gallery-sentinel" ref={sentinelRef} role="status" aria-live="polite">{busy ? <><span className="journey-gallery-loading" aria-hidden="true"/>{en ? "Loading images…" : "正在载入影像…"}</> : !page.page.hasMore && items.length > 0 ? en ? "All moments are here." : "所有影像已加载" : null}</div>
        </div>
      </div>
    </div>
    <div className="coast-container"><SiteFooter lang={lang}/></div>
    {displayLocation && selectedId && <JourneyViewer lang={lang} location={displayLocation} window={activeViewerWindow} layer={layer} detailsPending={detailsPending} pending={!activeViewerWindow || displayLocation.item.mediaId !== selectedId || displayLocation.page.query.kind !== (layer === "viewer" ? "image" : query.kind)} onLayer={changeLayer} onClose={close} onSelect={id => changeMedia(id, layer)}/>}
  </div>;
}
