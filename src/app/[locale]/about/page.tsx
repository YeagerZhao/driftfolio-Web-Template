import { pageMetadata } from "../page-metadata";
import { setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";
import { getAboutViewData } from "@/server/content";
import { AboutView } from "@/ui/views/about/AboutView";
import type { Locale } from "@/types";
export const revalidate=3600;
export async function generateMetadata({params}:{params:Promise<{locale:string}>}):Promise<Metadata>{return pageMetadata("about",(await params).locale);}
export default async function AboutPage({params}:{params:Promise<{locale:string}>}){const {locale}=await params;setRequestLocale(locale);return <AboutView lang={locale as Locale} {...await getAboutViewData(locale as Locale)}/>;}
