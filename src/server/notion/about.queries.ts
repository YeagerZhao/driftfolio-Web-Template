import { notionCacheScope } from "./cache-key";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import type {
  AboutHighlight,
  AboutProfile,
  AboutTimelineItem,
  Locale,
  SocialLink,
} from "@/types/content";
import type { AboutSectionItem } from "./types";
import {
  CACHE_TAGS,
  NEXT_REVALIDATE_SECONDS,
} from "@/server/cache";
import { getAboutDatabaseId } from "./config";
import { officialClient, queryNotionDatabase } from "./client";
import {
  aboutSectionToHighlight,
  aboutSectionToProfile,
  aboutSectionToTimelineItem,
  extractAboutSection,
  languageFilter,
  publishedFilter,
} from "./mappers";

const STATIC_SOCIAL_LINKS: SocialLink[] = [];

const getAboutSections = cache(async (locale: Locale): Promise<AboutSectionItem[]> => {
  const databaseId = getAboutDatabaseId();
  if (!officialClient || !databaseId) return [];


  try {
    const response = await queryNotionDatabase({
      database_id: databaseId,
      filter: { and: [publishedFilter(), ...languageFilter(locale)] },
      sorts: [{ property: "Period", direction: "descending" }],
    });

    const sections = response.results.map((page: unknown) =>
      extractAboutSection(page as unknown as Record<string, unknown>)
    );
    return sections;
  } catch (error) {
    console.error("Failed to fetch about sections");
    throw error;
  }
});

export const getAboutProfile = unstable_cache(
  async (locale: Locale): Promise<AboutProfile | null> => {
    const sections = await getAboutSections(locale);
    const profile = sections.find((item) => item.sectionType === "profile");
    return profile ? aboutSectionToProfile(profile) : null;
  },
  [notionCacheScope(), "notion-about-profile-v5"],
  {
    revalidate: NEXT_REVALIDATE_SECONDS,
    tags: [CACHE_TAGS.notion, CACHE_TAGS.about],
  }
);

export const getAboutTimeline = unstable_cache(
  async (locale: Locale): Promise<AboutTimelineItem[]> => {
    const sections = await getAboutSections(locale);
    return sections
      .filter((item) => item.sectionType === "timeline")
      .map(aboutSectionToTimelineItem);
  },
  [notionCacheScope(), "notion-about-timeline-v5"],
  {
    revalidate: NEXT_REVALIDATE_SECONDS,
    tags: [CACHE_TAGS.notion, CACHE_TAGS.about],
  }
);

export const getAboutHighlights = unstable_cache(
  async (locale: Locale): Promise<AboutHighlight[]> => {
    const sections = await getAboutSections(locale);
    return sections
      .filter((item) => item.sectionType === "highlight")
      .map(aboutSectionToHighlight);
  },
  [notionCacheScope(), "notion-about-highlights-v5"],
  {
    revalidate: NEXT_REVALIDATE_SECONDS,
    tags: [CACHE_TAGS.notion, CACHE_TAGS.about],
  }
);

export function getSocialLinks(): SocialLink[] {
  return STATIC_SOCIAL_LINKS;
}
