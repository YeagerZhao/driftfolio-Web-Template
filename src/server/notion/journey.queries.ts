import { notionCacheScope } from "./cache-key";
import { unstable_cache } from "next/cache";
import type { JourneyItem, JourneyPhoto, Locale } from "@/types/content";
import {
  CACHE_TAGS,
  NEXT_REVALIDATE_SECONDS,
} from "@/server/cache";
import { getJourneyDatabaseId, getJourneyPhotoDatabaseId } from "./config";
import { officialClient, queryNotionDatabase } from "./client";
import {
  extractJourneyItem,
  extractJourneyPhoto,
  languageFilter,
  publishedFilter,
} from "./mappers";

async function getJourneysRaw(locale?: Locale): Promise<JourneyItem[]> {
  const databaseId = getJourneyDatabaseId();
  if (!officialClient || !databaseId) return [];


  try {
    const response = await queryNotionDatabase({
      database_id: databaseId,
      filter: { and: [publishedFilter(), ...languageFilter(locale)] },
      sorts: [{ property: "Date", direction: "descending" }],
    });

    const journeys = response.results.map((page: unknown) =>
      extractJourneyItem(page as unknown as Record<string, unknown>)
    );
    return journeys;
  } catch (error) {
    console.error("Failed to fetch journeys");
    throw error;
  }
}

export const getJourneys = unstable_cache(
  async (locale?: Locale) => getJourneysRaw(locale),
  [notionCacheScope(), "notion-journeys-v5"],
  {
    revalidate: NEXT_REVALIDATE_SECONDS,
    tags: [CACHE_TAGS.notion, CACHE_TAGS.journey],
  }
);

async function getJourneyBySlugRaw(
  slug: string,
  locale?: Locale
): Promise<JourneyItem | null> {
  const databaseId = getJourneyDatabaseId();
  if (!officialClient || !databaseId) return null;


  const listHit = (await getJourneys(locale)).find((journey) => journey.slug === slug);
  if (listHit) {
    return listHit;
  }

  try {
    const response = await queryNotionDatabase({
      database_id: databaseId,
      filter: {
        and: [
          { property: "Slug", rich_text: { equals: slug } },
          publishedFilter(),
          ...languageFilter(locale),
        ],
      },
    });

    if (response.results.length === 0) {
      return null;
    }

    const journey = extractJourneyItem(
      response.results[0] as unknown as Record<string, unknown>
    );
    return journey;
  } catch (error) {
    console.error("Failed to fetch journey by slug");
    throw error;
  }
}

export const getJourneyBySlug = unstable_cache(
  async (slug: string, locale?: Locale) => getJourneyBySlugRaw(slug, locale),
  [notionCacheScope(), "notion-journey-by-slug-v5"],
  {
    revalidate: NEXT_REVALIDATE_SECONDS,
    tags: [CACHE_TAGS.notion, CACHE_TAGS.journey],
  }
);

async function getAllJourneySlugsRaw(): Promise<Array<{ slug: string; locale: string }>> {
  const databaseId = getJourneyDatabaseId();
  if (!officialClient || !databaseId) return [];


  try {
    const response = await queryNotionDatabase({
      database_id: databaseId,
      filter: publishedFilter(),
    });

    const slugs = response.results
      .map((page: unknown) => {
        const journey = extractJourneyItem(
          page as unknown as Record<string, unknown>
        );
        return { slug: journey.slug, locale: journey.language };
      })
      .filter(({ slug }: { slug: string }) => Boolean(slug));
    return slugs;
  } catch (error) {
    console.error("Failed to fetch journey slugs");
    throw error;
  }
}

export const getAllJourneySlugs = unstable_cache(
  async () => getAllJourneySlugsRaw(),
  [notionCacheScope(), "notion-journey-slugs-v5"],
  {
    revalidate: NEXT_REVALIDATE_SECONDS,
    tags: [CACHE_TAGS.notion, CACHE_TAGS.journey],
  }
);

async function getAllJourneyPhotosRaw(): Promise<JourneyPhoto[]> {
  const databaseId = getJourneyPhotoDatabaseId();
  if (!officialClient || !databaseId) return [];


  try {
    const response = await queryNotionDatabase({
      database_id: databaseId,
      filter: publishedFilter(),
      sorts: [
        { property: "Order", direction: "ascending" },
        { property: "Name", direction: "ascending" },
      ],
    });

    const photos = response.results.map((page: unknown) =>
      extractJourneyPhoto(page as unknown as Record<string, unknown>)
    );
    return photos;
  } catch (error) {
    console.error("Failed to fetch journey photos");
    throw error;
  }
}

/** One paginated published-photo read, shared by detail and the aggregate gallery. */
export const getAllPublishedJourneyPhotos = unstable_cache(
  getAllJourneyPhotosRaw,
  [notionCacheScope(), "notion-all-journey-photos-v1"],
  {
    revalidate: NEXT_REVALIDATE_SECONDS,
    tags: [CACHE_TAGS.notion, CACHE_TAGS.journeyPhotos],
  }
);

export const getJourneyPhotos = async (journeyId: string): Promise<JourneyPhoto[]> =>
  (await getAllPublishedJourneyPhotos()).filter(photo =>
    photo.journeyId === journeyId || photo.journeyIds.includes(journeyId)
  );
