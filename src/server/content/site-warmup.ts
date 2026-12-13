import "server-only";
import { siteConfig } from "@/config/site";
import { contentImageSource } from "@/lib/content-image-source";
import { ossDisplaySource, ossThumb, supportsOssDisplay } from "@/lib/oss-image";
import type { BlogPost, JourneyItem, Locale, Product } from "@/types/content";
import type { GalleryMediaItem } from "@/types/journey-gallery";
import type { SiteWarmupManifest, SiteWarmupPage, SiteWarmupPageKey, WarmupImageSource } from "@/types/site-warmup";
import { getAboutViewData, getBlogPosts, getJourneyGalleryPage, getJourneys, getProducts } from "./index";
import { homeSelection } from "./models";
import { blogCategoryLabel } from "@/shared/blog-categories.mjs";

export const SITE_WARMUP_IMAGE_LIMITS = { home: 4, blog: 3, product: 3, journey: 6, about: 0 } as const;
const DEFAULT_VIEWPORT_WIDTH = 1280;
const FONT_TEXT_LIMIT = 4000;

export interface SiteWarmupSources {
  getBlogPosts: typeof getBlogPosts;
  getProducts: typeof getProducts;
  getJourneys: typeof getJourneys;
  getJourneyGalleryPage: typeof getJourneyGalleryPage;
  getAboutViewData: typeof getAboutViewData;
}

export class SiteWarmupInputError extends Error {
  readonly status = 400;
  constructor() { super("Invalid warmup query"); }
}

/** Strict public input; absence of locale must not silently warm the wrong language. */
export function parseSiteWarmupQuery(url: URL): { locale: Locale; viewportWidth: number } {
  const locales = url.searchParams.getAll("locale"), widths = url.searchParams.getAll("width");
  const locale = locales[0], rawWidth = widths[0];
  if (locales.length !== 1 || (locale !== "zh" && locale !== "en") || widths.length > 1
    || (rawWidth !== undefined && !/^[1-9]\d{2,3}$/.test(rawWidth))) throw new SiteWarmupInputError();
  const viewportWidth = rawWidth === undefined ? DEFAULT_VIEWPORT_WIDTH : Number(rawWidth);
  if (viewportWidth < 240 || viewportWidth > 7680) throw new SiteWarmupInputError();
  return { locale, viewportWidth };
}

function fontText(...parts: Array<string | null | undefined>) {
  return parts.filter(Boolean).join("\n").replace(/\s+/g, " ").trim().slice(0, FONT_TEXT_LIMIT);
}

function publicImage(url: string) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password;
  } catch { return false; }
}

function cover(url: string | null, sizes: string, media?: string): WarmupImageSource | null {
  if (!url || !publicImage(url)) return null;
  // Same props as ProjectEntry / WritingEntry / HomeView's ContentImage.
  const image = contentImageSource({ src: url, alt: "", fill: true, unoptimized: true, sizes });
  return { ...image, ...(media ? { media } : {}), referrerPolicy: "no-referrer" };
}

function compactImages(images: Array<WarmupImageSource | null>, limit: number) {
  const seen = new Set<string>();
  return images.filter((image): image is WarmupImageSource => {
    if (!image) return false;
    const key = JSON.stringify(image);
    if (seen.has(key)) return false;
    seen.add(key); return true;
  }).slice(0, limit);
}

const productCovers = (items: Product[], catalog: boolean) => items.map(item => cover(item.coverImage, catalog ? "(max-width:800px) 88vw, 38vw" : "(max-width:600px) 88vw, 42vw"));
const blogCovers = (items: BlogPost[]) => items.map(item => cover(item.coverImage, "145px", "(min-width:601px)"));
const journeyCovers = (items: JourneyItem[]) => items.map(item => cover(item.coverImageUrl ? ossThumb(item.coverImageUrl, { preset: "thumb" }) : null, "(max-width:600px) 88vw, 42vw"));

/** Mirrors the current CSS viewport/container/rail geometry; no guessed photo ratio.
 * A resize after warmup may legitimately need a different derivative. */
export function warmupGalleryGeometry(viewportWidth: number) {
  const containerWidth = viewportWidth <= 1100 ? viewportWidth * .88 : Math.min(1180, viewportWidth * .86);
  const width = containerWidth - (viewportWidth <= 600 ? 0 : viewportWidth <= 1000 ? 176 : 216);
  const columns = width < 1360 ? 3 : 4;
  const spacing = width < 600 ? 6 : width < 900 ? 12 : 18;
  return { width, columnWidth: (width - spacing * (columns - 1)) / columns };
}

function galleryImages(items: GalleryMediaItem[], viewportWidth: number): WarmupImageSource[] {
  const geometry = warmupGalleryGeometry(viewportWidth);
  return compactImages(items.map(item => {
    const image = item.image;
    if (!image || !publicImage(image.url) || !image.width || !image.height
      || !Number.isFinite(image.width) || !Number.isFinite(image.height) || image.width <= 0 || image.height <= 0) return null;
    // Non-OSS image originals are never startup candidates. Only known public
    // provider posters may pass through, and their video/embed is never returned.
    const providerPoster = item.kind === "video" && /^(?:i\d+\.hdslb\.com|i\.ytimg\.com|img\.youtube\.com)$/.test(new URL(image.url).hostname);
    if (!supportsOssDisplay(image.url) && !providerPoster) return null;
    const panorama = item.kind === "image" && image.width / image.height >= 2.5;
    const boxWidth = panorama ? geometry.width : geometry.columnWidth;
    const source = ossDisplaySource(image.url, panorama ? "panorama" : "grid", {
      width: image.width, height: image.height, displayWidth: boxWidth,
      displayHeight: panorama ? undefined : boxWidth * image.height / image.width, dpr: 2,
    });
    return { src: source.src, ...(source.srcSet ? { srcSet: source.srcSet } : {}), sizes: `${Math.ceil(boxWidth)}px`, referrerPolicy: "no-referrer" as const };
  }), SITE_WARMUP_IMAGE_LIMITS.journey);
}

const navText = {
  zh: `${siteConfig.name} 首页 文章 项目 旅程 关于 搜索 查看全部`,
  en: `${siteConfig.name} Home Writing Projects Journey About Search View all`,
};

/** No new persistent or process cache: reuse the existing tagged facade caches.
 * allSettled keeps a source failure from discarding unrelated pages. */
export function createSiteWarmup(sources: SiteWarmupSources) {
  return async (locale: Locale, viewportWidth = DEFAULT_VIEWPORT_WIDTH): Promise<SiteWarmupManifest> => {
    // Also validate direct server callers; HTTP is not the only possible entry.
    if ((locale !== "zh" && locale !== "en") || !Number.isInteger(viewportWidth) || viewportWidth < 240 || viewportWidth > 7680) throw new SiteWarmupInputError();
    const [posts, products, journeys, gallery, about] = await Promise.allSettled([
      Promise.resolve().then(() => sources.getBlogPosts(locale)),
      Promise.resolve().then(() => sources.getProducts(locale)),
      Promise.resolve().then(() => sources.getJourneys(locale)),
      Promise.resolve().then(() => sources.getJourneyGalleryPage({ locale, fallback: "none", kind: "all", sort: "date", limit: 24 })),
      Promise.resolve().then(() => sources.getAboutViewData(locale)),
    ]);
    const page = (key: SiteWarmupPageKey, build: () => { images: WarmupImageSource[]; text: string }): SiteWarmupPage => {
      const href = `/${locale}${key === "home" ? "" : "/" + key}`;
      try {
        const result = build();
        return { key, href, status: "ready", images: result.images, fontText: fontText(navText[locale], result.text) };
      } catch {
        // No upstream error text, raw source or private identifiers in the DTO.
        return { key, href, status: "error", images: [], fontText: navText[locale], error: { code: "content_unavailable" } };
      }
    };
    const value = <T>(result: PromiseSettledResult<T>): T => {
      if (result.status === "rejected") throw result.reason;
      return result.value;
    };
    const pages = [
      page("home", () => {
        const selected = homeSelection(value(posts), value(products), value(journeys));
        return {
          images: compactImages([...productCovers(selected.products.slice(0, 2), false), ...blogCovers(selected.posts.slice(0, 1)), ...journeyCovers(selected.journeys.slice(0, 1))], SITE_WARMUP_IMAGE_LIMITS.home),
          text: fontText(locale === "zh" ? "文章 项目 旅程 了解更多 最近项目 最近文章 最近旅程" : siteConfig.description.en, siteConfig.description[locale], ...selected.products.flatMap(item => [item.name, item.description]), ...selected.posts.flatMap(item => [item.title, item.summary, ...item.tags.map(tag => blogCategoryLabel(tag, locale))]), ...selected.journeys.map(item => item.title)),
        };
      }),
      page("blog", () => {
        const published = value(posts), list = published.slice(0, SITE_WARMUP_IMAGE_LIMITS.blog);
        const tags = [...new Set(published.flatMap(item => item.tags))];
        return { images: compactImages(blogCovers(list), SITE_WARMUP_IMAGE_LIMITS.blog), text: fontText("My Blog", locale === "zh" ? "记录想法，拆解问题，分享实践。 标签 全部" : "Ideas, questions and things learned along the way. Tags All", ...tags.map(tag => blogCategoryLabel(tag, locale)), ...list.flatMap(item => [item.title, item.summary])) };
      }),
      page("product", () => {
        const list = value(products).slice(0, SITE_WARMUP_IMAGE_LIMITS.product);
        return { images: compactImages(productCovers(list, true), SITE_WARMUP_IMAGE_LIMITS.product), text: fontText("My Product", locale === "zh" ? "把想法做成可以使用的东西。" : "Turning ideas into things people can use.", ...list.flatMap(item => [item.name, item.description, ...item.tags])) };
      }),
      page("journey", () => {
        const list = value(gallery).items;
        return { images: galleryImages(list, viewportWidth), text: fontText("My Journey", locale === "zh" ? "用脚步丈量世界，用镜头记录生活。 全部影像 照片 视频 浏览旅程" : "Explore on foot. Keep a record through the lens. All media Photos Videos Browse the journey", ...list.slice(0, 6).flatMap(item => [item.memberships[0]?.title || item.title, item.groupMonth])) };
      }),
      page("about", () => {
        const data = value(about);
        return { images: [], text: fontText(data.profile?.headline || data.profile?.name || "About", data.profile?.subheadline, data.profile?.intro || (locale === "zh" ? "个人介绍暂未提供。" : "The introduction is not available yet.")) };
      }),
    ];
    return { schemaVersion: "1", locale, viewportWidth, pages };
  };
}

export const getSiteWarmupManifest = createSiteWarmup({ getBlogPosts, getProducts, getJourneys, getJourneyGalleryPage, getAboutViewData });

/** Always private/no-store: data-cache reuse is separate from manifest freshness. */
export async function siteWarmupResponse(request: Request, read = getSiteWarmupManifest): Promise<Response> {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  try {
    const { locale, viewportWidth } = parseSiteWarmupQuery(new URL(request.url));
    return Response.json(await read(locale, viewportWidth), { headers });
  } catch (error) {
    const invalid = error instanceof SiteWarmupInputError;
    return Response.json({ error: { code: invalid ? "invalid_query" : "content_unavailable" } }, { status: invalid ? 400 : 503, headers });
  }
}
