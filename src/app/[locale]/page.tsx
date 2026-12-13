import { pageMetadata } from "./page-metadata";
import { setRequestLocale } from "next-intl/server";
import { getHomeContent } from "@/server/content";
import { HomeView } from "@/ui/views/home/HomeView";
import type { Locale } from "@/types";
export const revalidate=3600;
export async function generateMetadata({params}:{params:Promise<{locale:string}>}){return pageMetadata("home",(await params).locale);}
export default async function HomePage({params}:{params:Promise<{locale:string}>}){const {locale}=await params;setRequestLocale(locale);const content=await getHomeContent(locale as Locale);return <HomeView lang={locale as Locale} {...content}/>;}
