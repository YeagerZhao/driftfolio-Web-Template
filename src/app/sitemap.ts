import { MetadataRoute } from "next";
import { siteConfig } from "@/lib/constants";
import {
  getAllBlogSlugs,
  getAllJourneySlugs,
  getAllProductSlugs,
} from "@/server/content";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [blogSlugs, productSlugs, journeySlugs] = await Promise.all([
    getAllBlogSlugs(),
    getAllProductSlugs(),
    getAllJourneySlugs(),
  ]);

  const blogPages = blogSlugs.map(({ slug, locale, lastModified }) => ({
    url: `${siteConfig.url}/${locale}/blog/${slug}`,
    lastModified,
    changeFrequency: "weekly" as const,
    priority: 0.7,
  }));

  const productPages = productSlugs.map(({ slug, locale, lastModified }) => ({
    url: `${siteConfig.url}/${locale}/product/${slug}`,
    lastModified,
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));

  const journeyPages = journeySlugs.map(({ slug, locale }) => ({
    url: `${siteConfig.url}/${locale}/journey/${slug}`,
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));

  const staticPages = ["zh", "en"].flatMap((locale) => [
    {
      url: `${siteConfig.url}/${locale}`,
      changeFrequency: "monthly" as const,
      priority: 1,
    },
    {
      url: `${siteConfig.url}/${locale}/blog`,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    },
    {
      url: `${siteConfig.url}/${locale}/product`,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    },
    {
      url: `${siteConfig.url}/${locale}/journey`,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    },
    {
      url: `${siteConfig.url}/${locale}/about`,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    },
  ]);

  return [...staticPages, ...blogPages, ...productPages, ...journeyPages];
}
