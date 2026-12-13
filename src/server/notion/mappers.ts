import type {
  AboutHighlight,
  AboutProfile,
  AboutTimelineItem,
  BlogPost,
  ContentType,
  ImageOrientation,
  JourneyItem,
  JourneyPhoto,
  JourneyType,
  Locale,
  Product,
  ProductStatus,
} from "@/types/content";
import type { AboutSectionItem, AboutSectionType, ContentItem } from "./types";
import type { DatabaseFilter, DatabaseFilterItem } from "@/types/notion";

export function getPlainText(richText: Array<{ plain_text: string }>): string {
  return richText.map((text) => text.plain_text).join("");
}

function pageProps(page: Record<string, unknown>) {
  return (page as { properties: Record<string, Record<string, unknown>> }).properties;
}

function propText(props: Record<string, Record<string, unknown>>, name: string) {
  const prop = props[name] as Record<string, unknown> | undefined;
  return getPlainText(
    ((prop?.rich_text || prop?.title) as Array<{ plain_text: string }>) || []
  );
}

function propSelect(props: Record<string, Record<string, unknown>>, name: string) {
  return (
    ((props[name] as Record<string, unknown> | undefined)?.select as {
      name?: string;
    } | null)?.name || ""
  );
}

function propCheckbox(props: Record<string, Record<string, unknown>>, name: string) {
  return Boolean((props[name] as Record<string, unknown> | undefined)?.checkbox);
}

function propNumber(props: Record<string, Record<string, unknown>>, name: string) {
  return ((props[name] as Record<string, unknown> | undefined)?.number as number) || 0;
}

function propUrl(props: Record<string, Record<string, unknown>>, name: string) {
  return ((props[name] as Record<string, unknown> | undefined)?.url as string) || null;
}

function propDate(props: Record<string, Record<string, unknown>>, name: string) {
  return (
    ((props[name] as Record<string, unknown> | undefined)?.date as { start?: string } | null)
      ?.start || ""
  );
}

function propDateRange(
  props: Record<string, Record<string, unknown>>,
  name: string
): { start: string | null; end: string | null } {
  const date = (props[name] as Record<string, unknown> | undefined)?.date as
    | { start?: string; end?: string | null }
    | null;
  return {
    start: date?.start || null,
    end: date?.end ?? null,
  };
}

function propMultiSelect(props: Record<string, Record<string, unknown>>, name: string) {
  return (
    ((props[name] as Record<string, unknown> | undefined)?.multi_select as Array<{
      name: string;
    }>) || []
  ).map((item) => item.name);
}

function propFilesUrl(props: Record<string, Record<string, unknown>>, name: string) {
  const files =
    ((props[name] as Record<string, unknown> | undefined)?.files as Array<{
      type: string;
      file?: { url: string };
      external?: { url: string };
    }>) || [];
  const first = files[0];
  if (!first) return null;
  if (first.type === "file") return first.file?.url || null;
  if (first.type === "external") return first.external?.url || null;
  return null;
}

function safeLocale(value: string): Locale {
  return value === "en" ? "en" : "zh";
}

function safeContentType(value: string): ContentType {
  return value === "product" ? "product" : "blog";
}

function safeProductStatus(value: string): ProductStatus {
  if (value === "completed" || value === "planned") return value;
  return "active";
}

function safeJourneyType(value: string): JourneyType {
  if (value === "vlog" || value === "anime-edit" || value === "travel-note") return value;
  return "album";
}

function safeOrientation(value: string): ImageOrientation {
  if (value === "portrait" || value === "square") return value;
  return "landscape";
}

function safeAboutSectionType(value: string): AboutSectionType {
  if (value === "timeline" || value === "highlight") return value;
  return "profile";
}

function dateParts(date: string) {
  const parsed = date ? new Date(date) : null;
  if (!parsed || Number.isNaN(parsed.getTime())) {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  }
  return { year: parsed.getFullYear(), month: parsed.getMonth() + 1 };
}

function orientationFromSize(width: number | null, height: number | null): ImageOrientation {
  if (!width || !height) return "landscape";
  if (Math.abs(width - height) <= Math.max(width, height) * 0.08) return "square";
  return height > width ? "portrait" : "landscape";
}

export function publishedFilter(): DatabaseFilterItem {
  return { property: "Published", checkbox: { equals: true } };
}

export function languageFilter(locale?: Locale): DatabaseFilterItem[] {
  return locale ? [{ property: "Language", select: { equals: locale } }] : [];
}

export function withLocaleFilter(locale?: Locale): DatabaseFilter {
  const filters = [publishedFilter(), ...languageFilter(locale)];
  return filters.length === 1 ? filters[0] : { and: filters };
}

export function extractCoverImage(page: Record<string, unknown>): string | null {
  const cover = (
    page as {
      cover?: {
        type: string;
        external?: { url: string };
        file?: { url: string };
      };
    }
  ).cover;

  if (!cover) return null;
  if (cover.type === "external") return cover.external?.url || null;
  if (cover.type === "file") return cover.file?.url || null;
  return null;
}

export function extractBlogPost(page: Record<string, unknown>): BlogPost {
  const props = pageProps(page);

  return {
    id: (page as { id: string }).id,
    title: propText(props, "Title"),
    slug: propText(props, "Slug"),
    summary: propText(props, "Summary"),
    date: propDate(props, "Date"),
    tags: propMultiSelect(props, "Tags"),
    language: safeLocale(propSelect(props, "Language")),
    published: propCheckbox(props, "Published"),
    coverImage: propFilesUrl(props, "CoverImage") || extractCoverImage(page),
    featured: propCheckbox(props, "Featured"),
  };
}

export function extractProduct(page: Record<string, unknown>): Product {
  const props = pageProps(page);

  const rawId = (page as { id: string }).id;
  const explicitSlug = propText(props, "Slug");

  return {
    id: rawId,
    slug: explicitSlug || rawId.replace(/-/g, ""),
    name: propText(props, "Name") || propText(props, "Title"),
    description: propText(props, "Description") || propText(props, "Summary"),
    date: propDate(props, "Date"),
    url: propUrl(props, "URL") || propUrl(props, "ProductUrl"),
    icon: propFilesUrl(props, "Icon"),
    coverImage: propFilesUrl(props, "CoverImage") || extractCoverImage(page),
    tags: propMultiSelect(props, "Tags"),
    status: safeProductStatus(propSelect(props, "Status")),
    language: safeLocale(propSelect(props, "Language")),
  };
}

export function extractContentItem(page: Record<string, unknown>): ContentItem {
  const props = pageProps(page);
  return {
    id: (page as { id: string }).id,
    type: safeContentType(propSelect(props, "ContentType")),
    title: propText(props, "Title"),
    slug: propText(props, "Slug"),
    summary: propText(props, "Summary"),
    date: propDate(props, "Date"),
    tags: propMultiSelect(props, "Tags"),
    category: propSelect(props, "Category") || null,
    language: safeLocale(propSelect(props, "Language")),
    published: propCheckbox(props, "Published"),
    featured: propCheckbox(props, "Featured"),
    coverImage: propFilesUrl(props, "CoverImage") || extractCoverImage(page),
    coverAlt: propText(props, "CoverAlt"),
    seoTitle: propText(props, "SEOTitle"),
    seoDescription: propText(props, "SEODescription"),
    sourceFolder: propText(props, "SourceFolder"),
    lastModified: typeof page.last_edited_time === "string" ? page.last_edited_time : undefined,
    productUrl: propUrl(props, "ProductUrl"),
    icon: propFilesUrl(props, "Icon"),
    status: safeProductStatus(propSelect(props, "Status")),
  };
}

export function contentToBlogPost(item: ContentItem): BlogPost {
  return {
    id: item.id,
    title: item.title,
    slug: item.slug,
    summary: item.summary,
    date: item.date,
    tags: item.tags,
    language: item.language,
    published: item.published,
    coverImage: item.coverImage,
    featured: item.featured,
    coverAlt: item.coverAlt, seoTitle: item.seoTitle, seoDescription: item.seoDescription, lastModified: item.lastModified,
  };
}

export function contentToProduct(item: ContentItem): Product {
  return {
    id: item.id,
    slug: item.slug,
    name: item.title,
    featured: item.featured, coverAlt: item.coverAlt, seoTitle: item.seoTitle, seoDescription: item.seoDescription, lastModified: item.lastModified,
    description: item.summary,
    date: item.date,
    url: item.productUrl,
    icon: item.icon,
    coverImage: item.coverImage,
    tags: item.tags,
    status: item.status,
    language: item.language,
  };
}

export function extractJourneyItem(page: Record<string, unknown>): JourneyItem {
  const props = pageProps(page);
  const date = propDate(props, "Date");
  const parts = dateParts(date);
  const coverWidth = propNumber(props, "CoverWidth") || null;
  const coverHeight = propNumber(props, "CoverHeight") || null;
  return {
    id: (page as { id: string }).id,
    title: propText(props, "Title"),
    language: safeLocale(propSelect(props, "Language")),
    slug: propText(props, "Slug"),
    type: safeJourneyType(propSelect(props, "Type")),
    year: propNumber(props, "Year") || parts.year,
    month: propNumber(props, "Month") || parts.month,
    date,
    place: propText(props, "Place"),
    summary: propText(props, "Summary"),
    feeling: propText(props, "Feeling"),
    shootingNote: propText(props, "ShootingNote"),
    coverImageUrl: propUrl(props, "CoverImageUrl"),
    coverWidth,
    coverHeight,
    coverOrientation:
      propSelect(props, "CoverOrientation")
        ? safeOrientation(propSelect(props, "CoverOrientation"))
        : orientationFromSize(coverWidth, coverHeight),
    videoUrl: propUrl(props, "VideoUrl"),
    published: propCheckbox(props, "Published"),
  };
}

export function extractJourneyPhoto(
  page: Record<string, unknown>
): JourneyPhoto {
  const props = pageProps(page);
  const relation =
    ((props.Journey as Record<string, unknown> | undefined)?.relation as Array<{
      id: string;
    }>) || [];

  return {
    id: (page as { id: string }).id,
    name: propText(props, "Name"),
    journeyId: relation[0]?.id || "",
    journeyIds: relation.map((item) => item.id),
    imageUrl: propUrl(props, "ImageUrl") || "",
    order: propNumber(props, "Order"),
    published: propCheckbox(props, "Published"),
    width: propNumber(props, "ImageWidth") || propNumber(props, "Width") || null,
    height: propNumber(props, "ImageHeight") || propNumber(props, "Height") || null,
    alt: propText(props, "Alt"),
    capturedAt: propDate(props, "CapturedAt") || null,
    capturedDate: propDate(props, "CapturedDate") || propText(props, "CapturedDate") || null,
    timeSource: propSelect(props, "TimeSource") === "exif" ? "exif" : "manual",
    caption: propText(props, "Caption") || null,
    location: propText(props, "Location") || null,
    shootingNote: propText(props, "ShootingNote") || null,
  };
}

export function extractAboutSection(page: Record<string, unknown>): AboutSectionItem {
  const props = pageProps(page);
  const range = propDateRange(props, "Period");
  return {
    id: (page as { id: string }).id,
    sectionType: safeAboutSectionType(propSelect(props, "SectionType")),
    title: propText(props, "Title"),
    language: safeLocale(propSelect(props, "Language")),
    published: propCheckbox(props, "Published"),
    headline: propText(props, "Headline"),
    subheadline: propText(props, "Subheadline"),
    intro: propText(props, "Intro"),
    periodStart: range.start,
    periodEnd: range.end,
    place: propText(props, "Place"),
    description: propText(props, "Description"),
    tone: propSelect(props, "Tone"),
    itemType: propSelect(props, "ItemType"),
  };
}

export function aboutSectionToProfile(item: AboutSectionItem): AboutProfile {
  return {
    id: item.id,
    name: item.title,
    language: item.language,
    headline: item.headline,
    subheadline: item.subheadline,
    intro: item.intro,
    published: item.published,
  };
}

export function aboutSectionToTimelineItem(item: AboutSectionItem): AboutTimelineItem {
  return {
    id: item.id,
    title: item.title,
    language: item.language,
    periodStart: item.periodStart,
    periodEnd: item.periodEnd,
    place: item.place,
    description: item.description,
    tone: item.tone,
    itemType: item.itemType,
    published: item.published,
  };
}

export function aboutSectionToHighlight(item: AboutSectionItem): AboutHighlight {
  return {
    id: item.id,
    title: item.title,
    language: item.language,
    type: item.itemType,
    periodStart: item.periodStart,
    periodEnd: item.periodEnd,
    description: item.description,
    tone: item.tone,
    published: item.published,
  };
}
