import type { BlogPost, Locale } from "@/types/content";
import {
  getAllContentSlugs,
  getBlogPostFromContentBySlug,
  getBlogPostsFromContent,
} from "./content.queries";

export async function getBlogPosts(locale?: Locale): Promise<BlogPost[]> {
  return getBlogPostsFromContent(locale);
}

export async function getBlogPostBySlug(
  slug: string,
  locale?: Locale
): Promise<BlogPost | null> {
  return getBlogPostFromContentBySlug(slug, locale);
}

export async function getAllBlogSlugs(): Promise<
  Array<{ slug: string; locale: string; lastModified?: string }>
> {
  return getAllContentSlugs("blog");
}
