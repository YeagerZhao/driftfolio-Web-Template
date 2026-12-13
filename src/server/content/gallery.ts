import "server-only";
import { isDemo } from "./source";
import { notionCacheScope } from "@/server/notion/cache-key";
import { getDemoJourneys, getDemoPhotos, demoRegisterMedia } from "@/server/demo";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import type { GalleryQueryInput, GalleryImageMetadata } from "@/types/journey-gallery";
import { getJourneys, getAllPublishedJourneyPhotos } from "@/server/notion/journey.queries";
import { CACHE_TAGS, NEXT_REVALIDATE_SECONDS } from "../cache/tags";
import { registerMedia } from "./client";
import { aggregateGallery, galleryPage, locateGalleryMedia, normalizeGalleryQuery, GalleryError } from "./gallery-core";
import { probePublicImageMetadata } from "./gallery-metadata";
import imageMetadataManifest from "./gallery-image-metadata.json";
import { createGalleryImageMetadataIndex, overlayGalleryImageMetadata } from "./gallery-metadata-index";
import imagePreviewManifest from "./gallery-image-previews.json";
import { createGalleryPreviewIndex, overlayGalleryPreviews } from "./gallery-preview-index";

const imageMetadataIndex=createGalleryImageMetadataIndex(imageMetadataManifest);
const imagePreviewIndex=createGalleryPreviewIndex(imagePreviewManifest);
const enrich=(data:Awaited<ReturnType<typeof snapshot>>)=>overlayGalleryPreviews(overlayGalleryImageMetadata(data,imageMetadataIndex),imagePreviewIndex);

const notionSnapshot=unstable_cache(async(locale:"zh"|"en",fallback:"none"|"zh")=>{
  const [journeys,photos]=await Promise.all([getJourneys(),getAllPublishedJourneyPhotos()]);
  return aggregateGallery(journeys,photos,registerMedia,locale,fallback);
},["published-journey-gallery-v3", notionCacheScope()],{revalidate:NEXT_REVALIDATE_SECONDS,tags:[CACHE_TAGS.notion,CACHE_TAGS.journey,CACHE_TAGS.journeyPhotos]});
const snapshot = async(locale:"zh"|"en",fallback:"none"|"zh") => isDemo() ? aggregateGallery(getDemoJourneys(),getDemoPhotos(),demoRegisterMedia,locale,fallback) : notionSnapshot(locale,fallback);
export const getJourneyGalleryPage=cache(async(input:GalleryQueryInput={})=>{
  const q=normalizeGalleryQuery(input);return galleryPage(enrich(await snapshot(q.locale,q.fallback)),q);
});
export const getJourneyGalleryMedia=cache(async(mediaId:string,input:GalleryQueryInput={})=>{
  const q=normalizeGalleryQuery(input);return locateGalleryMedia(enrich(await snapshot(q.locale,q.fallback)),mediaId,q);
});
let activeMetadata=0;
const pending=new Map<string,Promise<{width:number|null;height:number|null}>>();
const metadata=unstable_cache(async(url:string)=>{
  const waiting=pending.get(url);if(waiting)return waiting;
  if(activeMetadata>=2)throw new GalleryError(429,"metadata_busy","Image metadata service is busy");
  activeMetadata++;
  const task=probePublicImageMetadata(url).finally(()=>{activeMetadata--;pending.delete(url);});
  pending.set(url,task);return task;
},["published-image-dimensions-v1"],{revalidate:86400,tags:[CACHE_TAGS.journey,CACHE_TAGS.journeyPhotos]});
export const getJourneyGalleryMetadata=cache(async(mediaId:string,input:GalleryQueryInput={}):Promise<GalleryImageMetadata|null>=>{
  const q=normalizeGalleryQuery(input),item=overlayGalleryImageMetadata(await snapshot(q.locale,q.fallback),imageMetadataIndex).items.find(x=>x.mediaId===mediaId);
  if(!item)return null;
  if(!item.image)return {mediaId,width:null,height:null};
  if(item.image.width&&item.image.height)return {mediaId,width:item.image.width,height:item.image.height};
  const dimensions=await metadata(item.image.url);
  return {mediaId,...dimensions};
});
