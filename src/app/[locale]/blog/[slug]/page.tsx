import { blogCategoryLabel } from "@/shared/blog-categories.mjs";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { getContentDetail, getAllBlogSlugs } from "@/server/content";
import { contentMetadata } from "@/lib/content-metadata";
import { ContentLanguageAvailability } from "@/ui/components/navigation/ContentLanguages";
import { ArticleDetailView } from "@/ui/views/article/ArticleDetailView";
import { NotionBlocks } from "@/ui/views/article/NotionBlocks";
import type { Locale } from "@/types";
export const revalidate=3600;
export async function generateStaticParams(){return getAllBlogSlugs();}
export async function generateMetadata({params}:{params:Promise<{locale:string;slug:string}>}):Promise<Metadata>{const {locale,slug}=await params;const result=await getContentDetail("blog",slug,locale as Locale);if(!result)return {title:"Not found"};const p=result.data;return contentMetadata({title:p.seo.title,summary:p.seo.description,slug,locale,section:"blog",coverImage:p.seo.image?.url,availableLocales:p.translations.map(t=>t.locale),translations:p.translations,date:p.publishedAt||undefined,lastModified:p.updatedAt||undefined});}
export default async function BlogDetailPage({params}:{params:Promise<{locale:string;slug:string}>}){const {locale,slug}=await params;setRequestLocale(locale);const result=await getContentDetail("blog",slug,locale as Locale);if(!result)notFound();const p=result.data;return <ArticleDetailView title={p.title} summary={p.summary} date={p.publishedAt||""} tags={p.tags.map(tag=>blogCategoryLabel(tag,locale as Locale))} backHref="/blog" tocEntries={p.toc.map(t=>({id:t.id,text:t.title,level:t.level}))} tocLabel={locale==="zh"?"目录":"Contents"} visitUrl={p.product?.visitUrl} visitLabel={locale==="zh"?"访问项目":"Visit project"}><ContentLanguageAvailability locales={p.translations.map(t=>t.locale)} translations={p.translations}/>{p.document.nodes.length?<NotionBlocks blocks={p.document.nodes}/>:<p className="empty-state">{locale==="zh"?"暂无正文内容。":"No content yet."}</p>}</ArticleDetailView>;}
