import { lookup } from "node:dns/promises";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";
import { Readable } from "node:stream";
import { hash, isPrivateAddress, type MediaAsset } from "./resources";

export { isPrivateAddress } from "./resources";
export class MediaError extends Error {
  constructor(public status: number,message:string){super(message);this.name="MediaError";}
}
export interface MediaPolicy {
  hosts:string[];imageMaxBytes:number;fileMaxBytes:number;concurrency:number;timeoutMs:number;
  cacheTtlMs:number;cacheMaxBytes:number;cacheEntryMaxBytes:number;requestsPerMinute:number;
}
const numberEnv=(env:NodeJS.ProcessEnv,key:string,fallback:number)=>{const value=env[key]===undefined?fallback:Number(env[key]);if(!Number.isSafeInteger(value)||value<1)throw new Error(`${key} must be positive`);return value;};
export function readMediaPolicy(env:NodeJS.ProcessEnv=process.env):MediaPolicy {
  const hosts=["prod-files-secure.s3.us-west-2.amazonaws.com","s3.us-west-2.amazonaws.com","file.notion.so","img.notionusercontent.com","www.notion.so","notion.so",...(env.ALLOWED_IMAGE_PROXY_HOSTS || "").split(",").map(x=>x.trim()).filter(Boolean)];
  if(hosts.some(host=>!/^[A-Za-z0-9.-]+$/.test(host)))throw new Error("Media hosts must be exact hostnames");
  return {hosts,imageMaxBytes:numberEnv(env,"MEDIA_IMAGE_MAX_BYTES",10*1024*1024),fileMaxBytes:numberEnv(env,"MEDIA_FILE_MAX_BYTES",100*1024*1024),concurrency:numberEnv(env,"MEDIA_CONCURRENCY",4),timeoutMs:numberEnv(env,"MEDIA_TIMEOUT_MS",60000),cacheTtlMs:numberEnv(env,"MEDIA_CACHE_TTL_SECONDS",3600)*1000,cacheMaxBytes:numberEnv(env,"MEDIA_CACHE_MAX_BYTES",32*1024*1024),cacheEntryMaxBytes:numberEnv(env,"MEDIA_CACHE_ENTRY_MAX_BYTES",10*1024*1024),requestsPerMinute:numberEnv(env,"MEDIA_REQUESTS_PER_MINUTE",120)};
}
export type MediaTransport=(url:URL,range:string|undefined,timeoutMs:number)=>Promise<Response>;
export const secureMediaTransport:MediaTransport=async(url,range,timeoutMs)=>{
  const addresses=await lookup(url.hostname,{all:true});
  if(!addresses.length || addresses.some(item=>isPrivateAddress(item.address)))throw new MediaError(403,"Media destination is not public");
  const chosen=addresses[0];
  return new Promise<Response>((resolve,reject)=>{
    const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),timeoutMs);
    const request=httpsRequest(url,{signal:abort.signal,family:chosen.family,lookup:(_host,_options,callback)=>callback(null,chosen.address,chosen.family),headers:{"User-Agent":"NotionSiteStarter/1",...(range?{Range:range}:{})}},incoming=>{
      incoming.once("end",()=>clearTimeout(timer));incoming.once("close",()=>clearTimeout(timer));
      const headers=new Headers();for(const[name,value]of Object.entries(incoming.headers))if(value!==undefined)headers.set(name,Array.isArray(value)?value.join(", "):value);
      resolve(new Response(Readable.toWeb(incoming) as ReadableStream<Uint8Array>,{status:incoming.statusCode || 502,headers}));
    });
    request.once("error",error=>{clearTimeout(timer);reject(error);});request.end();
  });
};
export interface MediaResult {bytes:Uint8Array;mime:string;contentRange:string|null;sourceEtag:string|null}
/** Only bytes/inflight acceleration is process-local. Publication authority is always checked by the caller's Next cache index. */
export class SafeMediaReader {
  private cache=new Map<string,{value:MediaResult;expires:number;size:number}>();
  private pending=new Map<string,Promise<MediaResult>>();
  private cachedBytes=0;private active=0;private rate={until:0,count:0};
  constructor(private policy:MediaPolicy,private transport:MediaTransport=secureMediaTransport,private now=()=>Date.now()){}
  async read(asset:MediaAsset,range?:string,refresh?:()=>Promise<string|null>):Promise<MediaResult>{
    if(range && !/^bytes=(?:\d+-\d*|-\d+)$/.test(range))throw new MediaError(400,"Only one byte range is supported");
    if(this.rate.until<=this.now())this.rate={until:this.now()+60000,count:0};
    if(++this.rate.count>this.policy.requestsPerMinute)throw new MediaError(429,"Media request budget exceeded");
    const key=hash([asset.id,asset.url,asset.kind,range || "full"]),hit=this.cache.get(key);
    if(hit){if(hit.expires>this.now()){this.cache.delete(key);this.cache.set(key,hit);return hit.value;}this.cache.delete(key);this.cachedBytes-=hit.size;}
    const waiting=this.pending.get(key);if(waiting)return waiting;
    const task=this.readOrigin(asset,range,refresh).then(value=>{
      const size=value.bytes.byteLength;
      if(size<=this.policy.cacheEntryMaxBytes && size<=this.policy.cacheMaxBytes){
        for(const[k,v]of this.cache)if(v.expires<=this.now()){this.cache.delete(k);this.cachedBytes-=v.size;}
        while(this.cachedBytes+size>this.policy.cacheMaxBytes || this.cache.size>=512){const oldest=this.cache.entries().next().value;if(!oldest)break;this.cache.delete(oldest[0]);this.cachedBytes-=oldest[1].size;}
        this.cache.set(key,{value,size,expires:this.now()+this.policy.cacheTtlMs});this.cachedBytes+=size;
      }return value;
    }).finally(()=>{if(this.pending.get(key)===task)this.pending.delete(key);});
    this.pending.set(key,task);return task;
  }
  private async readOrigin(asset:MediaAsset,range:string|undefined,refresh?:()=>Promise<string|null>):Promise<MediaResult>{
    if(this.active>=this.policy.concurrency)throw new MediaError(429,"Media service is busy");this.active++;
    try{
      const load=(value:string)=>{const url=new URL(value);if(url.protocol!=="https:"||url.username||url.password||(url.port && url.port!=="443")||!this.policy.hosts.includes(url.hostname)||isIP(url.hostname))throw new MediaError(403,"Media destination is not allowed");return this.transport(url,range,this.policy.timeoutMs);};
      let response=await load(asset.url);
      if(!response.ok && refresh && [401,403,404].includes(response.status)){await response.body?.cancel();const fresh=await refresh();if(fresh)response=await load(fresh);}
      if(![200,206].includes(response.status)){await response.body?.cancel();throw new MediaError(response.status===416?416:503,"Media source is unavailable");}
      const mime=(response.headers.get("content-type")||"application/octet-stream").split(";")[0].trim().toLowerCase();
      const allowed=asset.kind==="image"?/^image\/(jpeg|png|webp|avif|gif)$/:asset.kind==="audio"?/^audio\/(mpeg|mp4|ogg|wav|webm|x-wav)$/:asset.kind==="video"?/^video\/(mp4|webm|ogg)$/:asset.kind==="pdf"?/^application\/pdf$/:/^(application\/octet-stream|application\/pdf|text\/plain|application\/zip)$/;
      if(!allowed.test(mime)){await response.body?.cancel();throw new MediaError(415,"Media type is not allowed");}
      const maxBytes=asset.kind==="image"?this.policy.imageMaxBytes:this.policy.fileMaxBytes;
      if(Number(response.headers.get("content-length"))>maxBytes){await response.body?.cancel();throw new MediaError(413,"Media exceeds its byte budget");}
      if(!response.body)throw new MediaError(503,"Media source returned no body");
      const reader=response.body.getReader(),parts:Uint8Array[]=[];let size=0;
      try{for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>maxBytes){await reader.cancel();throw new MediaError(413,"Media exceeds its byte budget");}parts.push(part.value);}}finally{reader.releaseLock();}
      const contentRange=response.status===206?response.headers.get("content-range"):null;
      if(response.status===206 && (!range||!contentRange||!/^bytes \d+-\d+\/\d+$/.test(contentRange)))throw new MediaError(503,"Invalid source range");
      const etag=response.headers.get("etag");
      return {bytes:Buffer.concat(parts,size),mime,contentRange,sourceEtag:etag && /^(?:W\/)?"[^"\r\n]+"$/.test(etag)?etag:null};
    }finally{this.active--;}
  }
}
