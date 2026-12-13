import "server-only";
import { isDemo } from "./source";
import { notionCacheScope } from "@/server/notion/cache-key";
import { unstable_cache } from "next/cache";
import { CACHE_TAGS, NEXT_REVALIDATE_SECONDS } from "@/server/cache/tags";
import { getContentItems } from "@/server/notion/content.queries";
import { getBlogPostBlocks, getProductBlocks } from "@/server/notion/page-content";
import { getJourneys, getAllPublishedJourneyPhotos } from "@/server/notion/journey.queries";
import { createMediaAsset, type MediaAsset } from "@/server/images/resources";
import { registerMedia } from "./client";
import { contentSummary, journeySummary, journeyModel } from "./models";
import { normalizeNotionDocument } from "./normalize";
import type { MediaInput, SourceBlock } from "./source-types";

/** Shared Next Data Cache is the only publication authority. Every Function can rebuild it independently. */
const getNotionPublishedMediaIndex=unstable_cache(async():Promise<MediaAsset[]>=>{
  const assets=new Map<string,MediaAsset>();
  const register=(input:MediaInput)=>{const asset=createMediaAsset(input);assets.set(asset.id,asset);return registerMedia(input);};
  const [blog,product,journeys,photos]=await Promise.all([getContentItems("blog"),getContentItems("product"),getJourneys(),getAllPublishedJourneyPhotos()]);
  await Promise.all([...blog,...product].filter(item=>item.published).map(async item=>{
    contentSummary(item,[],register);
    const blocks=item.type==="blog"?await getBlogPostBlocks(item.id):await getProductBlocks(item.id);
    normalizeNotionDocument(blocks as unknown as SourceBlock[],{title:item.title,owner:{type:item.type,locale:item.language,slug:item.slug},registerMedia:register});
  }));
  await Promise.all(journeys.filter(item=>item.published).map(async item=>{
    const summary=journeySummary(item,[],register);
    journeyModel(item,summary,photos.filter(photo=>photo.journeyId===item.id||photo.journeyIds.includes(item.id)),register);
  }));
  return [...assets.values()];
},["published-media-index-v2", notionCacheScope()],{revalidate:NEXT_REVALIDATE_SECONDS,tags:Object.values(CACHE_TAGS)});

export const getPublishedMediaIndex = async():Promise<MediaAsset[]> => isDemo() ? [] : getNotionPublishedMediaIndex();
