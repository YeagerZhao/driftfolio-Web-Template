import { pageMetadata } from "../page-metadata";
import { setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";
import { JourneyView } from "@/ui/views/journey/JourneyView";
import { getJourneyGalleryPage } from "@/server/content";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata("journey", locale);
}

export const revalidate = 3600;

export default async function JourneyPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  const lang = locale as "en" | "zh";
  setRequestLocale(locale);

  const query = await searchParams;
  const first = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;
  const kind = first(query.kind);
  const initialPage = await getJourneyGalleryPage({
    locale: lang,
    q: first(query.q),
    // Month/album links are positions in one continuous gallery, never filters.
    month: null,
    albumId: null,
    sort: "date",
    kind: kind === "image" || kind === "video" ? kind : "all",
    fallback: first(query.fallback) === "zh" ? "zh" : "none",
  });

  return <JourneyView lang={lang} initialPage={initialPage} />;
}
