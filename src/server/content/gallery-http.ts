import type { GalleryQueryInput } from "@/types/journey-gallery";
import { GalleryError, normalizeGalleryQuery } from "./gallery-core";
export function galleryQueryFromUrl(request:Request) {
  const p=new URL(request.url).searchParams;
  return normalizeGalleryQuery({
    locale:(p.get("locale") || "zh") as GalleryQueryInput["locale"],
    fallback:(p.get("fallback") || "none") as GalleryQueryInput["fallback"],
    kind:(p.get("kind") || "all") as GalleryQueryInput["kind"],
    sort:(p.get("sort") || undefined) as GalleryQueryInput["sort"],
    q:p.get("q") || "",albumId:p.get("albumId"),month:p.get("month"),cursor:p.get("cursor"),
    limit:p.has("limit")?Number(p.get("limit")):24,
  });
}
export function galleryJson(data:unknown,status=200) {return Response.json(data,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});}
export function galleryHttpError(error:unknown) {
  if(error instanceof GalleryError)return galleryJson({error:{code:error.code,message:error.message}},error.status);
  console.error("Gallery content source is unavailable");
  return galleryJson({error:{code:"source_unavailable",message:"Gallery content is temporarily unavailable"}},503);
}
