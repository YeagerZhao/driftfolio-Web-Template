import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getPublishedMediaIndex } from "@/server/content/media-index";
import { officialClient, withNotionRequestLimit } from "@/server/notion/client";
import { hash, legacyAssetId, lookupPublishedAsset, type MediaAsset } from "./resources";
import { MediaError, readMediaPolicy, SafeMediaReader } from "./transport";

// Optional per-Function byte acceleration; never used as a publication registry.
let reader:SafeMediaReader | undefined;
const object=(value:unknown):Record<string,unknown>=>value && typeof value==="object"?value as Record<string,unknown>:{};
const string=(value:unknown)=>typeof value==="string"?value:"";
const fileUrl=(value:unknown)=>string(object(object(value).file).url)||string(object(object(value).external).url)||null;
async function refresh(asset:MediaAsset):Promise<string|null>{
  if(!officialClient)return null;
  if(asset.source.kind==="block"){
    const block=object(await withNotionRequestLimit(()=>officialClient!.blocks.retrieve({block_id:asset.source.id})));
    return fileUrl(block[string(block.type)]);
  }
  if(asset.source.kind==="page"){
    const page=object(await withNotionRequestLimit(()=>officialClient!.pages.retrieve({page_id:asset.source.id}))),property=object(object(page.properties)[asset.source.property || "CoverImage"]);
    return fileUrl(Array.isArray(property.files)?property.files[0]:null)||string(property.url)||fileUrl(page.cover);
  }
  return null;
}
export async function proxyNotionImage(request:NextRequest){
  const params=request.nextUrl.searchParams,reference=params.get("assetId") || (params.get("url")?legacyAssetId(params.get("url")!,params.get("blockId")):null);
  const error=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store"}});
  if(!reference)return error("Missing media reference",400);
  try{
    const asset=lookupPublishedAsset(await getPublishedMediaIndex(),reference);
    if(!asset)return error("Media is not available",404);
    reader ||= new SafeMediaReader(readMediaPolicy());
    const result=await reader.read(asset,request.headers.get("range") || undefined,()=>refresh(asset));
    // Re-check authoritative publication after I/O; old in-flight bytes cannot
    // bypass a Next tag invalidation or a replaced source reference.
    const current=lookupPublishedAsset(await getPublishedMediaIndex(),reference);
    if(!current || current.id!==asset.id || current.url!==asset.url)return error("Media is no longer available",404);
    const etag=result.contentRange?result.sourceEtag:`"${hash(result.bytes)}"`;
    const headers=new Headers({"Content-Type":result.mime,"Content-Length":String(result.bytes.byteLength),"Cache-Control":"public, max-age=0, must-revalidate","X-Content-Type-Options":"nosniff","Accept-Ranges":"bytes"});
    if(etag)headers.set("ETag",etag);
    if(etag && !result.contentRange && request.headers.get("if-none-match")===etag)return new NextResponse(null,{status:304,headers});
    if(result.contentRange)headers.set("Content-Range",result.contentRange);
    if(asset.kind==="file")headers.set("Content-Disposition",'attachment; filename="download"');
    return new NextResponse(Buffer.from(result.bytes),{status:result.contentRange?206:200,headers});
  }catch(failure){return error(failure instanceof MediaError?failure.message:"Media temporarily unavailable",failure instanceof MediaError?failure.status:503);}
}
