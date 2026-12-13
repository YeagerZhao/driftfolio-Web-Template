import { pageMetadata } from "../page-metadata";
import { setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";
import { getBlogPosts } from "@/server/content";
import { BlogIndexView } from "@/ui/views/blog/BlogIndexView";
import type { Locale } from "@/types";
export const revalidate=3600;
export async function generateMetadata({params}:{params:Promise<{locale:string}>}):Promise<Metadata>{return pageMetadata("blog",(await params).locale);}
export default async function BlogPage({params}:{params:Promise<{locale:string}>}){const {locale}=await params;setRequestLocale(locale);return <BlogIndexView lang={locale as Locale} posts={await getBlogPosts(locale as Locale)}/>;}
