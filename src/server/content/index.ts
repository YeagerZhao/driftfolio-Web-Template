import "server-only";
import { cache } from "react";
import { documentToc, parseContract } from "@notion-site/contracts";
import type { ContentType, Locale, RouteEntry } from "@notion-site/contracts";
import { getAllContentSlugs as notionSlugs, getContentItemBySlug as notionItem, getContentItems as notionItems } from "@/server/notion/content.queries";
import { getBlogPostBlocks as notionBlogBlocks, getProductBlocks as notionProductBlocks } from "@/server/notion/page-content";
import { getAllJourneySlugs as notionJourneySlugs, getJourneys as notionJourneys, getJourneyBySlug as notionJourneyBySlug, getJourneyPhotos as notionPhotos } from "@/server/notion/journey.queries";
import { getAboutProfile as notionAboutProfile, getAboutTimeline as notionAboutTimeline, getAboutHighlights as notionAboutHighlights } from "@/server/notion/about.queries";
import { contentEnvelope, registerMedia as registerNotionMedia } from "./client";
import { contentSummary, journeySummary, translationsFor, contentSeo, journeyModel, aboutModel, homeSelection } from "./models";
import { normalizeNotionDocument } from "./normalize";
import type { SourceBlock, MediaInput } from "./source-types";
import { toBlog, toProduct, toJourney, toAbout } from "./mappers";

import { isDemo } from "./source";
import { demoContentItems, demoContentItem, demoContentSlugs, demoBlocks, getDemoJourneys, getDemoPhotos, demoJourneySlugs, demoAbout, demoRegisterMedia } from "@/server/demo";
const getContentItems = (type:ContentType, locale?:Locale) => isDemo() ? Promise.resolve(demoContentItems(type,locale)) : notionItems(type,locale);
const getContentItemBySlug = (type:ContentType,slug:string,locale:Locale) => isDemo() ? Promise.resolve(demoContentItem(type,slug,locale)) : notionItem(type,slug,locale);
const getAllContentSlugs = (type:ContentType) => isDemo() ? Promise.resolve(demoContentSlugs(type)) : notionSlugs(type);
const getBlogPostBlocks = (id:string) => isDemo() ? Promise.resolve(demoBlocks(id)) : notionBlogBlocks(id);
const getProductBlocks = (id:string) => isDemo() ? Promise.resolve(demoBlocks(id)) : notionProductBlocks(id);
const sourceJourneys = (locale?:Locale) => isDemo() ? Promise.resolve(getDemoJourneys(locale)) : notionJourneys(locale);
const sourceJourneyBySlug = (slug:string,locale:Locale) => isDemo() ? Promise.resolve(getDemoJourneys(locale).find(item=>item.slug===slug)||null) : notionJourneyBySlug(slug,locale);
const sourceJourneySlugs = () => isDemo() ? Promise.resolve(demoJourneySlugs()) : notionJourneySlugs();
const getJourneyPhotos = (id:string) => isDemo() ? Promise.resolve(getDemoPhotos(id)) : notionPhotos(id);
const getAboutProfile = (locale:Locale) => isDemo() ? Promise.resolve(demoAbout(locale).profile) : notionAboutProfile(locale);
const getAboutTimeline = (locale:Locale) => isDemo() ? Promise.resolve(demoAbout(locale).timeline) : notionAboutTimeline(locale);
const getAboutHighlights = (locale:Locale) => isDemo() ? Promise.resolve(demoAbout(locale).highlights) : notionAboutHighlights(locale);
const registerMedia = (input:MediaInput) => isDemo() ? demoRegisterMedia(input) : registerNotionMedia(input);

async function summaries(type:ContentType,locale:Locale){
  const [items,routes]=await Promise.all([getContentItems(type,locale),getAllContentSlugs(type)]);
  return items.map(item=>parseContract("ContentSummary",contentSummary(item,translationsFor(item.slug,routes),registerMedia)));
}
export const getContentDetail=cache(async(type:ContentType,slug:string,locale:Locale)=>{
  const item=await getContentItemBySlug(type,slug,locale);if(!item)return null;
  const [blocks,routes]=await Promise.all([type==="blog"?getBlogPostBlocks(item.id):getProductBlocks(item.id),getAllContentSlugs(type)]);
  const summary=contentSummary(item,translationsFor(slug,routes),registerMedia);
  const document=normalizeNotionDocument(blocks as unknown as SourceBlock[],{title:item.title,owner:{type,locale,slug},registerMedia});
  return contentEnvelope("ContentDetailResponse",{...summary,document,toc:documentToc(document.nodes),seo:contentSeo(item,summary)});
});
export const getJourneyDetail=cache(async(slug:string,locale:Locale)=>{
  const item=await sourceJourneyBySlug(slug,locale);if(!item)return null;
  const [photos,routes]=await Promise.all([item.type==="vlog"||item.type==="anime-edit"?Promise.resolve([]):getJourneyPhotos(item.id),sourceJourneySlugs()]);
  return contentEnvelope("JourneyDetailResponse",journeyModel(item,journeySummary(item,translationsFor(slug,routes),registerMedia),photos,registerMedia));
});
export const getPublishedRoutes=cache(async():Promise<RouteEntry[]>=>{
  const [blog,product,journey]=await Promise.all([getAllContentSlugs("blog"),getAllContentSlugs("product"),sourceJourneySlugs()]);
  return [...blog.map(item=>({type:"blog" as const,...item})),...product.map(item=>({type:"product" as const,...item})),...journey.map(item=>({type:"journey" as const,...item}))].map(item=>parseContract("RouteEntry",{type:item.type,locale:item.locale,slug:item.slug,updatedAt:"lastModified" in item?item.lastModified || null:null,translations:translationsFor(item.slug,item.type==="blog"?blog:item.type==="product"?product:journey)}));
});
export async function getBlogPosts(locale:Locale="zh"){return (await summaries("blog",locale)).map(toBlog);}
export async function getProducts(locale:Locale="zh"){return (await summaries("product",locale)).map(toProduct);}
export async function getJourneys(locale:Locale="zh"){
  const [items,routes]=await Promise.all([sourceJourneys(locale),sourceJourneySlugs()]);
  return items.map(item=>toJourney(parseContract("JourneySummary",journeySummary(item,translationsFor(item.slug,routes),registerMedia))));
}
export async function getHomeContent(locale:Locale){const [posts,products,journeys]=await Promise.all([getBlogPosts(locale),getProducts(locale),getJourneys(locale)]);return homeSelection(posts,products,journeys);}
export async function getBlogPostBySlug(slug:string,locale:Locale="zh"){const item=await getContentDetail("blog",slug,locale);return item?toBlog(item.data):null;}
export async function getProductBySlug(slug:string,locale:Locale="zh"){const item=await getContentDetail("product",slug,locale);return item?toProduct(item.data):null;}
export async function getJourneyBySlug(slug:string,locale:Locale="zh"){const item=await getJourneyDetail(slug,locale);return item?toJourney(item.data):null;}
export async function getAllBlogSlugs(){return getAllContentSlugs("blog");}
export async function getAllProductSlugs(){return getAllContentSlugs("product");}
export async function getAllJourneySlugs(){return sourceJourneySlugs();}
export const getAboutData=cache(async(locale:Locale)=>{
  const [profile,timeline,highlights]=await Promise.all([getAboutProfile(locale),getAboutTimeline(locale),getAboutHighlights(locale)]);
  return contentEnvelope("AboutResponse",aboutModel(locale,profile,timeline,highlights));
});
export async function getAboutViewData(locale:Locale){return toAbout((await getAboutData(locale)).data);}
export {toBlog,toProduct,toJourney,toPhotos} from "./mappers";
export {getJourneyGalleryPage,getJourneyGalleryMedia,getJourneyGalleryMetadata} from "./gallery";
