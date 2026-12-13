export const NEXT_REVALIDATE_SECONDS = 60 * 60;

export const CACHE_TAGS = {
  notion: "notion",
  content: "content",
  blogPosts: "blog-posts",
  blogContent: "blog-content",
  products: "products",
  productContent: "product-content",
  journey: "journey",
  journeyPhotos: "journey-photos",
  about: "about",
} as const;

export function cacheTagsForDomains(domains: string[]): string[] {
  const domainTags: Record<string, string[]> = {
    blog: [CACHE_TAGS.blogPosts, CACHE_TAGS.blogContent],
    product: [CACHE_TAGS.products, CACHE_TAGS.productContent],
    journey: [CACHE_TAGS.journey, CACHE_TAGS.journeyPhotos],
    about: [CACHE_TAGS.about],
    all: Object.values(CACHE_TAGS),
  };
  return [...new Set(domains.flatMap(domain => domainTags[domain] || []))];
}

export const DEFAULT_REVALIDATE_PATHS = [
  "/zh",
  "/en",
  "/zh/blog",
  "/en/blog",
  "/zh/product",
  "/en/product",
  "/zh/journey",
  "/en/journey",
  "/zh/about",
  "/en/about",
] as const;
