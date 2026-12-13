import { notFound, permanentRedirect } from "next/navigation";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { getAllJourneySlugs, getJourneys } from "@/server/content";

export const revalidate = 3600;
export async function generateStaticParams() {
  return (await getAllJourneySlugs()).filter(item => hasLocale(routing.locales, item.locale));
}

/** Published legacy URLs resolve into the complete month gallery, without album filtering. */
export default async function JourneyDetailPage({ params }: { params: Promise<{ slug: string; locale: string }> }) {
  const { slug, locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const journey = (await getJourneys(locale)).find(item => item.slug === slug && item.language === locale && item.published);
  if (!journey) notFound();
  permanentRedirect(`/${locale}/journey?anchor=${encodeURIComponent(journey.id)}`);
}
