import type { Metadata } from "next";
import { siteConfig } from "./constants";

export function contentMetadata({ title, summary, slug, locale, section, coverImage, availableLocales, translations, date, lastModified }: {
  title: string; summary: string; slug: string; locale: string; section: string;
  coverImage?: string | null; availableLocales: string[]; translations?: Array<{locale:string;slug:string}>; date?: string; lastModified?: string;
}): Metadata {
  const url = `${siteConfig.url}/${locale}/${section}/${slug}`;
  return {
    title, description: summary,
    alternates: { canonical: url, languages: Object.fromEntries((translations || availableLocales.map(locale => ({locale,slug}))).map((t) => [t.locale, `${siteConfig.url}/${t.locale}/${section}/${t.slug}`])) },
    openGraph: { title, description: summary, url, type: section === "blog" ? "article" : "website", locale: locale === "zh" ? "zh_CN" : "en_US",
      ...(section === "blog" ? { publishedTime: date, modifiedTime: lastModified } : {}),
      ...(coverImage ? { images: [{ url: coverImage }] } : {}),
    },
    twitter: { card: coverImage ? "summary_large_image" : "summary", title, description: summary, ...(coverImage ? { images: [coverImage] } : {}) },
  };
}
