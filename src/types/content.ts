export type Locale = "en" | "zh";
export type ContentType = "blog" | "product";
export type JourneyType = "album" | "vlog" | "anime-edit" | "travel-note";
export type ImageOrientation = "landscape" | "portrait" | "square";

/** Product lifecycle status, sourced from the Notion `Status` select field.
 *  Falls back to "active" when the field is missing / unrecognised so older
 *  rows keep their old "进行中 / In Progress" badge. */
export type ProductStatus = "completed" | "active" | "planned";

export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  summary: string;
  date: string;
  tags: string[];
  language: Locale;
  published: boolean;
  coverImage: string | null;
  featured: boolean;
  coverAlt?: string;
  seoTitle?: string;
  seoDescription?: string;
  lastModified?: string;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  description: string;
  date: string;
  url: string | null;
  icon: string | null;
  coverImage: string | null;
  tags: string[];
  status: ProductStatus;
  language: Locale;
  coverAlt?: string;
  seoTitle?: string;
  seoDescription?: string;
  lastModified?: string;
  featured?: boolean;
}


export interface JourneyItem {
  id: string;
  title: string;
  language: Locale;
  slug: string;
  type: JourneyType;
  year: number;
  month: number;
  date: string;
  place: string;
  summary: string;
  feeling: string;
  shootingNote: string;
  coverImageUrl: string | null;
  coverWidth: number | null;
  coverHeight: number | null;
  coverOrientation: ImageOrientation;
  videoUrl: string | null;
  published: boolean;
}

export interface JourneyPhoto {
  id: string;
  name: string;
  journeyId: string;
  journeyIds: string[];
  imageUrl: string;
  order: number;
  published: boolean;
  width?: number | null;
  height?: number | null;
  alt?: string;
  variants?: import("@notion-site/contracts").MediaVariants;
  capturedAt?: string | null;
  capturedDate?: string | null;
  timeSource?: "manual" | "exif" | "unknown";
  caption?: string | null;
  location?: string | null;
  shootingNote?: string | null;
  exif?: Record<string, string> | null;
}

export interface AboutProfile {
  id: string;
  name: string;
  language: Locale;
  headline: string;
  subheadline: string;
  intro: string;
  published: boolean;
}

export interface AboutTimelineItem {
  id: string;
  title: string;
  language: Locale;
  periodStart: string | null;
  periodEnd: string | null;
  place: string;
  description: string;
  tone: string;
  itemType: string;
  published: boolean;
}

export interface AboutHighlight {
  id: string;
  title: string;
  language: Locale;
  type: string;
  periodStart: string | null;
  periodEnd: string | null;
  description: string;
  tone: string;
  published: boolean;
}


export interface SocialLink {
  id: string;
  platform: string;
  handle: string;
  url: string;
  icon: "film" | "camera" | "book-open" | "github";
  accent: string;
  order: number;
  published: boolean;
}
