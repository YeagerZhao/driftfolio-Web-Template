import type { Locale, MediaRef, VideoRef } from "@notion-site/contracts";

export type GalleryKind = "all" | "image" | "video";
export type GalleryTimePrecision = "second" | "day" | "month" | "unknown";
export type GalleryTimeSource = "exif" | "manual" | "unknown";
export interface GalleryQuery {
  locale: Locale;
  fallback: "none" | "zh";
  q: string;
  kind: GalleryKind;
  sort: "date" | "album";
  albumId: string | null;
  month: string | null;
  cursor: string | null;
  limit: number;
}
export type GalleryQueryInput = Partial<GalleryQuery>;
export interface GalleryMembership {
  journeyId: string;
  slug: string;
  title: string;
  locale: Locale;
  href: string;
  date: string | null;
  year: number;
  month: number;
  place: string;
  summary: string;
  feeling: string;
  shootingNote: string;
  /** Original CMS Order; it may contain gaps or ties and is not a display index. */
  order: number;
  /** One-based position in this entire published album, before any query filters. */
  sequence: number;
}
/** Public, JSON-serializable media. image.url is the existing original source,
 * never a declaration that opening the viewer should request that URL. */
export interface GalleryMediaItem {
  mediaId: string;
  kind: "image" | "video";
  locale: Locale;
  contentLocale: Locale;
  isFallback: boolean;
  title: string;
  caption: string | null;
  image: MediaRef | null;
  video: VideoRef | null;
  /** Verified <=32px inline WebP; display-only, never a remote preview request. */
  previewDataUrl: string | null;
  memberships: GalleryMembership[];
  /** memberships[0] is the primary, selected-language album. */
  primaryMembershipId: string;
  /** Equal to memberships[0].sequence; independent of filtering and pagination. */
  albumSequence: number;
  capturedAt: string | null;
  capturedDate: string | null;
  timePrecision: GalleryTimePrecision;
  timeSource: GalleryTimeSource;
  groupMonth: string;
  groupTimeSource: "captured" | "journey-date" | "journey-month" | "unknown";
  location: string | null;
  shootingNote: string | null;
  exif: Record<string, string> | null;
}
export interface GalleryNavigationAlbum {
  id: string;
  slug: string;
  title: string;
  locale: Locale;
  count: number;
  targetMediaId: string;
}
export interface GalleryNavigationMonth {
  key: string;
  count: number;
  targetMediaId: string;
  albums: GalleryNavigationAlbum[];
}
export interface GalleryPage {
  items: GalleryMediaItem[];
  query: GalleryQuery;
  revision: string;
  page: { nextCursor: string | null; hasMore: boolean; total: number };
  facets: {
    months: Array<{ key: string; count: number }>;
    albums: Array<{ id: string; slug: string; title: string; count: number }>;
    /** Full locale/fallback + q + kind result in date-flow order, excluding
     * legacy month/album filters, cursor and limit. Targets are scroll anchors. */
    navigation: GalleryNavigationMonth[];
  };
}
export interface GalleryMediaLocation {
  item: GalleryMediaItem;
  page: GalleryPage;
  position: number;
  total: number;
  previousMediaId: string | null;
  nextMediaId: string | null;
  scope: { month: string | null; albumId: string | null; revision: string };
}
export interface GalleryImageMetadata {
  mediaId: string;
  width: number | null;
  height: number | null;
}
