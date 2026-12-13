import type { Locale, Product } from "@/types/content";
import {
  getAllContentSlugs,
  getProductFromContentBySlug,
  getProductsFromContent,
} from "./content.queries";

export async function getProducts(locale?: Locale): Promise<Product[]> {
  return getProductsFromContent(locale);
}

export async function getProductBySlug(
  slug: string,
  locale?: Locale
): Promise<Product | null> {
  return getProductFromContentBySlug(slug, locale);
}

export async function getAllProductSlugs(): Promise<
  Array<{ slug: string; locale: string; lastModified?: string }>
> {
  return getAllContentSlugs("product");
}
