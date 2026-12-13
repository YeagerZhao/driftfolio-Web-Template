import type { ContentType, Locale } from "@notion-site/contracts";

/** Private CMS input types. These never cross the content facade into UI props. */
export type SourceBlock = { id: string; type: string; has_children?: boolean; children?: SourceBlock[]; [key: string]: unknown };
export interface MediaOwner { type: ContentType | "journey"; locale: Locale; slug: string }
export interface MediaSource { kind: "block" | "page" | "external"; id: string; property?: string }
export interface MediaInput {
  url: string; source: MediaSource; owner: MediaOwner;
  kind?: "image" | "audio" | "video" | "pdf" | "file";
  alt?: string; width?: number | null; height?: number | null;
}
