import type { ContentSummary, JourneySummary, JourneyDetail, MediaRef, VideoRef, AboutData } from "@notion-site/contracts";
import type { BlogPost, Product, JourneyItem, JourneyPhoto, AboutProfile, AboutTimelineItem, AboutHighlight } from "@/types/content";

export function toBlog(item: ContentSummary): BlogPost {
  return { id: item.id, title: item.title, slug: item.slug, summary: item.summary, date: item.publishedAt || "", tags: item.tags, language: item.locale, published: true, coverImage: item.cover?.url || null, coverAlt: item.cover?.alt || item.title, featured: item.featured, lastModified: item.updatedAt || undefined };
}
export function toProduct(item: ContentSummary): Product {
  return { id: item.id, name: item.title, slug: item.slug, description: item.summary, date: item.publishedAt || "", tags: item.tags, language: item.locale, coverImage: item.cover?.url || null, coverAlt: item.cover?.alt || item.title, featured: item.featured, status: item.product?.status || "active", url: item.product?.visitUrl || null, icon: item.product?.icon?.url || null, lastModified: item.updatedAt || undefined };
}
function videoUrl(video: VideoRef | null | undefined) {
  if (!video) return null;
  if (video.provider === "bilibili") return `https://www.bilibili.com/video/${video.videoId}${video.page > 1 ? `?p=${video.page}` : ""}`;
  if (video.provider === "youtube") return `https://www.youtube.com/watch?v=${video.videoId}`;
  return video.provider === "file" ? video.media.url : video.url;
}
export function toJourney(item: JourneySummary | JourneyDetail): JourneyItem {
  return { id: item.id, title: item.title, language: item.locale, slug: item.slug, type: item.type, year: item.year, month: item.month, date: item.date || "", place: item.place, summary: item.summary, feeling: "feeling" in item ? item.feeling : "", shootingNote: "shootingNote" in item ? item.shootingNote : "", coverImageUrl: item.cover?.url || null, coverWidth: item.cover?.width || null, coverHeight: item.cover?.height || null, coverOrientation: item.coverOrientation, videoUrl: "video" in item ? videoUrl(item.video) : null, published: true };
}
export function toPhotos(item: JourneyDetail): JourneyPhoto[] {
  return item.photos.map(p => ({ id: p.id, name: p.name, journeyId: item.id, journeyIds: [item.id], imageUrl: p.image.url, order: p.order, published: true, width:p.image.width,height:p.image.height,alt:p.image.alt,variants:p.image.variants }));
}
export function toAbout(item: AboutData): {profile: AboutProfile | null; timeline: AboutTimelineItem[]; highlights: AboutHighlight[]} {
  return { profile: item.profile ? { ...item.profile, language: item.locale, published: true } : null, timeline: item.timeline.map(t => ({ ...t, language: item.locale, published: true })), highlights: item.highlights.map(h => ({ ...h, type: h.itemType, language: item.locale, published: true })) };
}
export function mediaUrl(media: MediaRef | null) { return media?.url || null; }
