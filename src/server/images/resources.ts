import { createHash } from "node:crypto";
import { isIP } from "node:net";
import type { MediaRef } from "@notion-site/contracts";
import type { MediaInput } from "../content/source-types";

export const hash = (value: unknown) => createHash("sha256").update(typeof value === "string" || value instanceof Uint8Array ? value : JSON.stringify(value)).digest("hex");
export interface MediaAsset extends MediaInput { id: string; kind: MediaRef["kind"] }
export function isPrivateAddress(address: string): boolean {
  if (isIP(address) === 4) {
    const [a,b] = address.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19));
  }
  if (isIP(address) === 6) {
    const lower=address.toLowerCase();
    if(lower.startsWith("::ffff:"))return isPrivateAddress(lower.slice(7)) || !isIP(lower.slice(7));
    return lower === "::" || lower === "::1" || lower.startsWith("fc") || lower.startsWith("fd") || /^fe[89ab]/.test(lower) || lower.startsWith("ff");
  }
  return true;
}
export function createMediaAsset(input: MediaInput): MediaAsset {
  const parsed=new URL(input.url),hostname=parsed.hostname.replace(/^\[|\]$/g,"");
  if(parsed.protocol!=="https:" || parsed.username || parsed.password || hostname==="localhost" || hostname.endsWith(".localhost") || (isIP(hostname) && isPrivateAddress(hostname)))throw new Error("Published media has an invalid URL");
  return {...input,id:`asset_${hash([input.owner,input.source]).slice(0,48)}`,kind:input.kind || "image"};
}
export function mediaRef(input: MediaInput): MediaRef {
  const asset=createMediaAsset(input),url=new URL(input.url);
  const temporary=input.source.kind!=="external" && (/\.(amazonaws\.com|notion\.so|notionusercontent\.com)$/.test(url.hostname) || ["notion.so","file.notion.so","img.notionusercontent.com"].includes(url.hostname) || [...url.searchParams.keys()].some(key=>/^x-amz-(signature|credential|security-token)$/i.test(key)));
  return {id:asset.id,kind:asset.kind,url:temporary ? `/api/notion-image?assetId=${asset.id}` : url.toString(),alt:input.alt || "",width:input.width || null,height:input.height || null,mimeType:null};
}
export function legacyAssetId(url: string, blockId?: string | null): string {
  return blockId && /^[a-f0-9-]{32,36}$/i.test(blockId) ? `legacy_${blockId.replace(/-/g,"").toLowerCase()}` : `legacyurl_${hash(url).slice(0,32)}`;
}
/** The caller supplies only a cache-tagged, published-source index, never a process registration map. */
export function lookupPublishedAsset(index: readonly MediaAsset[], reference: string): MediaAsset | undefined {
  if(/^asset_[a-f0-9]{48}$/.test(reference))return index.find(asset=>asset.id===reference);
  if(/^legacy_[a-f0-9]{32}$/.test(reference))return index.find(asset=>asset.source.kind==="block" && asset.source.id.replace(/-/g,"").toLowerCase()===reference.slice(7));
  if(/^legacyurl_[a-f0-9]{32}$/.test(reference))return index.find(asset=>hash(asset.url).slice(0,32)===reference.slice(10));
  return undefined;
}
