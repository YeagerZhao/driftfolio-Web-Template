import { pageMetadata } from "../page-metadata";
import { setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";
import { getProducts } from "@/server/content";
import { ProductIndexView } from "@/ui/views/product/ProductIndexView";
import type { Locale } from "@/types";
export const revalidate=3600;
export async function generateMetadata({params}:{params:Promise<{locale:string}>}):Promise<Metadata>{return pageMetadata("product",(await params).locale);}
export default async function ProductPage({params}:{params:Promise<{locale:string}>}){const {locale}=await params;setRequestLocale(locale);return <ProductIndexView lang={locale as Locale} products={await getProducts(locale as Locale)}/>;}
