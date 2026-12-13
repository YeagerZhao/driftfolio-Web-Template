import "@fontsource-variable/newsreader/wght.css";
import "@fontsource-variable/newsreader/wght-italic.css";
import "@fontsource-variable/noto-sans-sc/wght.css";
import "@fontsource-variable/noto-serif-sc/wght.css";
import "@fontsource-variable/spline-sans-mono/wght.css";
import "@fontsource-variable/spline-sans-mono/wght-italic.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getMessages,setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { siteConfig } from "@/config/site";
import { SiteNav } from "@/ui/components/navigation/SiteNav";
import { NavigationStateProvider } from "@/ui/components/navigation/NavigationStateProvider";
import { ContentLanguagesProvider } from "@/ui/components/navigation/ContentLanguages";
import "../globals.css";
export function generateStaticParams(){return routing.locales.map(locale=>({locale}));}
export async function generateMetadata({params}:{params:Promise<{locale:string}>}):Promise<Metadata>{const {locale}=await params;const lang=locale==="en"?"en":"zh";return {title:{default:siteConfig.name,template:"%s | "+siteConfig.name},description:siteConfig.description[lang],metadataBase:new URL(siteConfig.url),openGraph:{title:siteConfig.name,description:siteConfig.description[lang],siteName:siteConfig.name,locale:lang==="zh"?"zh_CN":"en_US",type:"website"}};}
export default async function LocaleLayout({children,params}:{children:ReactNode;params:Promise<{locale:string}>}){const {locale}=await params;if(!hasLocale(routing.locales,locale))notFound();setRequestLocale(locale);const messages=await getMessages();return <html lang={locale}><body className="coast-site"><div className="coast-paper-material" aria-hidden="true"/><NextIntlClientProvider messages={messages}><ContentLanguagesProvider><a className="skip-link" href="#main-content">{locale==="zh"?"跳到正文":"Skip to content"}</a><NavigationStateProvider><SiteNav/></NavigationStateProvider><main id="main-content" className="site-main" tabIndex={-1}>{children}</main></ContentLanguagesProvider></NextIntlClientProvider></body></html>;}
