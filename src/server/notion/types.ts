import type { ContentType, Locale, ProductStatus } from "@/types/content";

/** Private CMS metadata, never passed wholesale into UI props. */
export interface ContentItem {
  id:string;type:ContentType;title:string;slug:string;summary:string;date:string;
  tags:string[];category:string|null;language:Locale;published:boolean;featured:boolean;
  coverImage:string|null;coverAlt:string;seoTitle:string;seoDescription:string;
  sourceFolder:string;productUrl:string|null;icon:string|null;status:ProductStatus;lastModified?:string;
}
export type AboutSectionType="profile"|"timeline"|"highlight";
export interface AboutSectionItem {
  id:string;sectionType:AboutSectionType;title:string;language:Locale;published:boolean;
  headline:string;subheadline:string;intro:string;periodStart:string|null;periodEnd:string|null;
  place:string;description:string;tone:string;itemType:string;
}
