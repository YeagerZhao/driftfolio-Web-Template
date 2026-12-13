import { notionCacheScope } from "./cache-key";
import { unstable_cache } from "next/cache";
import type { ContentType, Locale } from "@/types/content";
import type { ContentItem } from "./types";
import {
  CACHE_TAGS,
  NEXT_REVALIDATE_SECONDS,
} from "@/server/cache";
import { getContentDatabaseId } from "./config";
import { officialClient, queryNotionDatabase } from "./client";
import {
  contentToBlogPost,
  contentToProduct,
  extractContentItem,
  languageFilter,
  publishedFilter,
} from "./mappers";
import type { BlogPost, Product } from "@/types/content";

export function isContentDatabaseConfigured() {
  return Boolean(officialClient && getContentDatabaseId());
}

function contentTypeFilter(type: ContentType) {
  return { property: "ContentType", select: { equals: type } };
}

async function getContentItemsRaw(
  type: ContentType,
  locale?: Locale
): Promise<ContentItem[]> {
  const databaseId = getContentDatabaseId();
  if (!officialClient || !databaseId) return [];


  try {
    const response = await queryNotionDatabase({
      database_id: databaseId,
      filter: {
        and: [contentTypeFilter(type), publishedFilter(), ...languageFilter(locale)],
      },
      sorts: [{ property: "Date", direction: "descending" }],
    });

    const items = response.results.map((page: unknown) =>
      extractContentItem(page as unknown as Record<string, unknown>)
    );
    return items;
  } catch (error) {
    console.error(`Failed to fetch ${type} content items`);
    throw error;
  }
}

export async function getContentItems(type: ContentType, locale?: Locale) {
  return unstable_cache(
    async () => getContentItemsRaw(type, locale),
    [notionCacheScope(), "getContentItems-v5", type, locale || "all"],
    { revalidate: NEXT_REVALIDATE_SECONDS, tags: [CACHE_TAGS.notion, CACHE_TAGS.content, type === "blog" ? CACHE_TAGS.blogPosts : CACHE_TAGS.products] }
  )();
}

async function getContentItemBySlugRaw(
  type: ContentType,
  slug: string,
  locale?: Locale
): Promise<ContentItem | null> {
  const databaseId = getContentDatabaseId();
  if (!officialClient || !databaseId) return null;


  const items = await getContentItems(type, locale);
  const listHit = items.find((item) => item.slug === slug);
  if (listHit) {
    return listHit;
  }

  try {
    const response = await queryNotionDatabase({
      database_id: databaseId,
      filter: {
        and: [
          contentTypeFilter(type),
          { property: "Slug", rich_text: { equals: slug } },
          publishedFilter(),
          ...languageFilter(locale),
        ],
      },
    });

    if (response.results.length === 0) {
      return null;
    }

    const item = extractContentItem(
      response.results[0] as unknown as Record<string, unknown>
    );
    return item;
  } catch (error) {
    console.error(`Failed to fetch ${type} content item by slug`);
    throw error;
  }
}

export async function getContentItemBySlug(type: ContentType, slug: string, locale?: Locale) {
  return unstable_cache(
    async () => getContentItemBySlugRaw(type, slug, locale),
    [notionCacheScope(), "getContentItemBySlug-v5", type, slug, locale || "all"],
    { revalidate: NEXT_REVALIDATE_SECONDS, tags: [CACHE_TAGS.notion, CACHE_TAGS.content, type === "blog" ? CACHE_TAGS.blogPosts : CACHE_TAGS.products] }
  )();
}

async function getAllContentSlugsRaw(
  type: ContentType
): Promise<Array<{ slug: string; locale: string; lastModified?: string }>> {
  const databaseId = getContentDatabaseId();
  if (!officialClient || !databaseId) return [];


  try {
    const response = await queryNotionDatabase({
      database_id: databaseId,
      filter: { and: [contentTypeFilter(type), publishedFilter()] },
    });

    const slugs = response.results
      .map((page: unknown) => {
        const item = extractContentItem(
          page as unknown as Record<string, unknown>
        );
        return { slug: item.slug, locale: item.language, lastModified: item.lastModified };
      })
      .filter(({ slug }: { slug: string }) => Boolean(slug));
    return slugs;
  } catch (error) {
    console.error(`Failed to fetch ${type} content slugs`);
    throw error;
  }
}

export async function getAllContentSlugs(type: ContentType) {
  return unstable_cache(
    async () => getAllContentSlugsRaw(type),
    [notionCacheScope(), "getAllContentSlugs-v5", type],
    { revalidate: NEXT_REVALIDATE_SECONDS, tags: [CACHE_TAGS.notion, CACHE_TAGS.content, type === "blog" ? CACHE_TAGS.blogPosts : CACHE_TAGS.products] }
  )();
}

export async function getBlogPostsFromContent(locale?: Locale): Promise<BlogPost[]> {
  return (await getContentItems("blog", locale)).map(contentToBlogPost);
}

export async function getBlogPostFromContentBySlug(
  slug: string,
  locale?: Locale
): Promise<BlogPost | null> {
  const item = await getContentItemBySlug("blog", slug, locale);
  return item ? contentToBlogPost(item) : null;
}

export async function getProductsFromContent(locale?: Locale): Promise<Product[]> {
  return (await getContentItems("product", locale)).map(contentToProduct);
}

export async function getProductFromContentBySlug(
  slug: string,
  locale?: Locale
): Promise<Product | null> {
  const item = await getContentItemBySlug("product", slug, locale);
  return item ? contentToProduct(item) : null;
}
