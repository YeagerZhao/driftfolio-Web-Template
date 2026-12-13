import "server-only";
import { createHash } from "node:crypto";
import { cache } from "react";
import { documentToc, parseContract } from "@notion-site/contracts";
import type { ContentType, Locale, MediaRef } from "@notion-site/contracts";
import { loadDemoContent, loadDemoGallery, loadDemoAbout } from "../../../examples/demo/load.mjs";
import type { ContentItem } from "../notion/types";
import type { SourceBlock, MediaInput } from "../content/source-types";
import type { JourneyItem, JourneyPhoto, AboutProfile, AboutTimelineItem, AboutHighlight } from "@/types/content";
import { normalizeNotionDocument } from "../content/normalize";
import { contentSummary, contentSeo, translationsFor } from "../content/models";

type DemoRecord = { type: ContentType; slug: string; language: Locale; title: string; summary: string; date: string; tags: string[]; coverImage?: string; featured?: boolean; published?: boolean; status?: "completed" | "active" | "planned"; blocks: SourceBlock[] };
// Importing the facade in Notion mode must not read removable demo files.
const contentRecords = cache(() => loadDemoContent() as DemoRecord[]);
const galleryRecords = cache(() => loadDemoGallery() as { journeys: JourneyItem[]; photos: JourneyPhoto[] });
const aboutRecords = cache(() => loadDemoAbout() as Record<Locale, { profile: AboutProfile; timeline: AboutTimelineItem[]; highlights: AboutHighlight[] }>);
const identity = (record: Pick<DemoRecord, "type" | "language" | "slug">) => "demo-" + record.type + "-" + record.language + "-" + record.slug;

/** Local demo fixtures have a separate registration path. Production media
 * registration remains strict and never accepts arbitrary local paths. */
export function demoRegisterMedia(input: MediaInput): MediaRef {
  if (input.kind && input.kind !== "image") throw new Error("Demo fixtures only register images.");
  if (!/^\/demo\/[a-z0-9-]+\.svg$/.test(input.url)) throw new Error("Demo media must reference a controlled /demo SVG fixture.");
  return parseContract("MediaRef", {
    id: "asset_" + createHash("sha256").update(input.url).digest("hex").slice(0, 24),
    kind: "image", url: input.url, alt: input.alt || "Geometric demonstration image",
    width: input.width || null, height: input.height || null, mimeType: "image/svg+xml",
  });
}

export function demoContentItems(type: ContentType, locale?: Locale): ContentItem[] {
  return contentRecords().filter((record) => record.type === type && record.published !== false && (!locale || record.language === locale)).map((record) => ({
    id: identity(record), type: record.type, title: record.title, slug: record.slug, summary: record.summary, date: record.date,
    tags: record.tags, category: null, language: record.language, published: true, featured: Boolean(record.featured),
    coverImage: record.coverImage || null, coverAlt: record.title, seoTitle: record.title, seoDescription: record.summary, sourceFolder: "",
    productUrl: null, icon: null, status: record.status || "active", lastModified: record.date + "T00:00:00.000Z",
  })).sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}
export function demoContentItem(type: ContentType, slug: string, locale: Locale): ContentItem | null {
  return demoContentItems(type, locale).find((item) => item.slug === slug) || null;
}
export function demoContentSlugs(type: ContentType) {
  return demoContentItems(type).map((item) => ({ slug: item.slug, locale: item.language, lastModified: item.lastModified }));
}
export function demoBlocks(id: string): SourceBlock[] {
  const record = contentRecords().find((item) => identity(item) === id && item.published !== false);
  if (!record) throw new Error("Demo document does not exist: " + id);
  return record.blocks;
}
export function getDemoJourneys(locale?: Locale): JourneyItem[] {
  return galleryRecords().journeys.filter((item) => item.published && (!locale || item.language === locale));
}
export function getDemoPhotos(journeyId?: string): JourneyPhoto[] {
  return galleryRecords().photos.filter((photo) => photo.published && (!journeyId || photo.journeyId === journeyId || photo.journeyIds.includes(journeyId)));
}
export function demoJourneySlugs() {
  return getDemoJourneys().map((item) => ({ slug: item.slug, locale: item.language }));
}
export function demoAbout(locale: Locale) {
  return aboutRecords()[locale];
}

/** Exercise the same normalization and DTO contract as a CMS-backed detail. */
export function demoContentDetail(type: ContentType, slug: string, locale: Locale) {
  const item = demoContentItem(type, slug, locale);
  if (!item) return null;
  const summary = contentSummary(item, translationsFor(slug, demoContentSlugs(type)), demoRegisterMedia);
  const document = normalizeNotionDocument(demoBlocks(item.id), { title: item.title, owner: { type, locale, slug }, registerMedia: demoRegisterMedia });
  return parseContract("ContentDetailResponse", {
    data: { ...summary, document, toc: documentToc(document.nodes), seo: contentSeo(item, summary) },
    meta: { schemaVersion: "1", revision: createHash("sha256").update(JSON.stringify(document)).digest("hex").slice(0, 40), generatedAt: "2026-01-15T00:00:00.000Z", requestId: "demo-" + item.id },
  });
}
