import { createHash } from "node:crypto";
import type { MediaRef, VideoRef } from "@notion-site/contracts";
import type { JourneyItem, JourneyPhoto } from "@/types/content";
import type { GalleryMediaItem, GalleryMembership, GalleryPage, GalleryQuery, GalleryQueryInput, GalleryMediaLocation, GalleryNavigationAlbum, GalleryNavigationMonth } from "@/types/journey-gallery";
import type { MediaInput, MediaOwner } from "./source-types";

const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value) || "null").digest("hex");
const publicId = (prefix: string, value: string) => prefix+"_"+createHash("sha256").update(value).digest("hex").slice(0,24);
const positive = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 100000 ? value : null;
export class GalleryError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); this.name="GalleryError"; }
}
export function normalizeGalleryQuery(input: GalleryQueryInput = {}): GalleryQuery {
  if(input.q!==undefined&&typeof input.q!=="string")throw new GalleryError(400,"invalid_query","Invalid gallery search");
  const locale=input.locale ?? "zh", fallback=input.fallback ?? "none", kind=input.kind ?? "all";
  const q=(input.q ?? "").trim(), albumId=input.albumId || null, month=input.month || null;
  const limit=input.limit ?? 24, cursor=input.cursor || null, sort=input.sort ?? (albumId ? "album" : "date");
  if(!["zh","en"].includes(locale)||!["none","zh"].includes(fallback)||!["all","image","video"].includes(kind)||!["date","album"].includes(sort))throw new GalleryError(400,"invalid_query","Invalid gallery filter");
  if(q.length>256 || (albumId && !/^[\p{L}\p{N}_.-]{1,200}$/u.test(albumId)) || (month && !/^(?:\d{4}-(?:0[1-9]|1[0-2])|undated)$/.test(month)) || !Number.isInteger(limit)||limit<1||limit>60 || (cursor && (!/^[A-Za-z0-9_-]+$/.test(cursor)||cursor.length>2048)))throw new GalleryError(400,"invalid_query","Invalid gallery query");
  return {locale,fallback,q,kind,sort,albumId,month,cursor,limit};
}
function datePart(value: string | null | undefined) {
  const match=value?.match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);if(!match)return null;
  const [year,month,day]=match.slice(1).map(Number),d=new Date(Date.UTC(year,month-1,day));
  return d.getUTCFullYear()===year&&d.getUTCMonth()===month-1&&d.getUTCDate()===day?match[0].slice(0,10):null;
}
function monthPart(year:number,month:number) {return Number.isInteger(year)&&year>=1000&&year<=9999&&Number.isInteger(month)&&month>=1&&month<=12?String(year)+"-"+String(month).padStart(2,"0"):"undated";}
function capture(photo?:JourneyPhoto) {
  const value=photo?.capturedAt || null;
  const capturedAt=value && /T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value)&&datePart(value)&&Number.isFinite(Date.parse(value)) ? value : null;
  const raw=photo?.capturedDate || (value ? datePart(value) : null);
  const capturedDate=raw && (datePart(raw) || /^\d{4}-(?:0[1-9]|1[0-2])$/.test(raw)) ? raw.slice(0,10) : null;
  return {capturedAt,capturedDate,timePrecision:capturedAt?"second" as const:capturedDate?(capturedDate.length===7?"month" as const:"day" as const):"unknown" as const,timeSource:capturedAt||capturedDate?(photo?.timeSource==="exif"?"exif" as const:"manual" as const):"unknown" as const};
}
function membership(item:JourneyItem,order:number):GalleryMembership {
  const journeyId=publicId("journey",item.language+":"+item.slug);
  return {journeyId,slug:item.slug,title:item.title,locale:item.language,href:"/"+item.language+"/journey?anchor="+encodeURIComponent(journeyId),date:datePart(item.date),year:item.year,month:item.month,place:item.place,summary:item.summary,feeling:item.feeling,shootingNote:item.shootingNote,order,sequence:0};
}
function primaryOrder(a:GalleryMembership,b:GalleryMembership) {return (b.date || monthPart(b.year,b.month)).localeCompare(a.date || monthPart(a.year,a.month))||a.journeyId.localeCompare(b.journeyId);}
type Register=(input:MediaInput)=>MediaRef;
export interface GallerySnapshot {items:GalleryMediaItem[];revision:string}
export function aggregateGallery(journeys:readonly JourneyItem[],photos:readonly JourneyPhoto[],register:Register,locale:"zh"|"en",fallback:"none"|"zh"="none"):GallerySnapshot {
  const parents=new Map(journeys.filter(x=>x.published).map(x=>[x.id,x]));
  const unique=new Map<string,JourneyPhoto>();
  for(const p of photos)if(p.published){const old=unique.get(p.id);unique.set(p.id,old?{...old,journeyIds:[...new Set([...old.journeyIds,...p.journeyIds,old.journeyId,p.journeyId])]}:p);}
  const items:GalleryMediaItem[]=[];
  // Collect all published album members before selecting a response language.
  // This keeps secondary membership indices independent of locale fallback.
  const albumMembers=new Map<string,Map<string,number>>();
  function append(sourceId:string,kind:"image"|"video",owners:JourneyItem[],url:string|null,width:number|null,height:number|null,photo?:JourneyPhoto,video?:VideoRef|null,imageSourceId=sourceId,imageOwner?:MediaOwner) {
    const all=[...new Map(owners.map(x=>{const m=membership(x,photo?.order ?? 0);return [m.journeyId,m] as const;})).values()].sort(primaryOrder);
    const mediaId=publicId(kind==="image"?"photo":"video",sourceId);
    for(const member of all){let records=albumMembers.get(member.journeyId);if(!records){records=new Map();albumMembers.set(member.journeyId,records);}records.set(mediaId,member.order);}
    const native=all.filter(x=>x.locale===locale),eligible=native.length?native:locale==="en"&&fallback==="zh"?all.filter(x=>x.locale==="zh"):[];
    const primary=eligible[0];if(!primary)return;
    const owner=imageOwner ?? {type:"journey" as const,locale:primary.locale,slug:primary.slug};
    let image:MediaRef|null=null;
    if(url){try{image=register({url,kind:"image",source:{kind:"page",id:imageSourceId,property:kind==="image"?"ImageUrl":"CoverImageUrl"},owner,alt:photo?.alt || photo?.caption || photo?.name || primary.title,width:positive(width),height:positive(height)});
      if(photo?.variants)image={...image,variants:photo.variants};
    }catch{/* Keep the published record as an unavailable-media entry. */}}
    const captured=capture(photo),captureDate=captured.capturedAt?.slice(0,10)||captured.capturedDate;
    const groupMonth=captureDate?.slice(0,7)||primary.date?.slice(0,7)||monthPart(primary.year,primary.month);
    items.push({mediaId,kind,locale,contentLocale:primary.locale,isFallback:primary.locale!==locale,title:photo?.name || primary.title,caption:photo?.caption || null,image,video:video ?? null,previewDataUrl:null,memberships:[primary,...all.filter(m=>m.journeyId!==primary.journeyId)],primaryMembershipId:primary.journeyId,albumSequence:0,...captured,groupMonth,groupTimeSource:captureDate?"captured":primary.date?"journey-date":groupMonth!=="undated"?"journey-month":"unknown",location:photo?.location || primary.place || null,shootingNote:photo?.shootingNote || primary.shootingNote || null,exif:photo?.exif || null});
  }
  for(const photo of [...unique.values()].sort((a,b)=>a.id.localeCompare(b.id))){
    const owners=[...new Set([photo.journeyId,...photo.journeyIds])].flatMap(id=>parents.has(id)?[parents.get(id)!]:[]);
    if(owners.length)append(photo.id,"image",owners,photo.imageUrl || null,photo.width ?? null,photo.height ?? null,photo);
  }
  const videos=new Map<string,{owners:JourneyItem[];video:VideoRef|null;cover:JourneyItem}>();
  for(const item of [...parents.values()].sort((a,b)=>a.id.localeCompare(b.id)))if(item.type==="vlog"||item.type==="anime-edit"){
    const raw=item.videoUrl;let parsed:VideoRef|null=null;
    try{
      if(!raw)throw new Error("Missing video");
      const u=new URL(raw);if(u.protocol!=="https:"||u.username||u.password)throw new Error("Invalid video URL");
      const bili=/^(?:www\.)?bilibili\.com$/.test(u.hostname)?u.pathname.match(/\/video\/(BV[A-Za-z0-9]+|av\d+)/i):null;
      const yt=u.hostname==="youtu.be"?u.pathname.slice(1):/^(?:www\.|m\.)?youtube\.com$/.test(u.hostname)?u.searchParams.get("v")||u.pathname.split("/").filter(Boolean).at(-1):null;
      parsed=bili?{provider:"bilibili",videoId:bili[1],page:Math.max(1,Number(u.searchParams.get("p"))||1)}:yt&&/^[\w-]{11}$/.test(yt)?{provider:"youtube",videoId:yt}:/\.(?:mp4|webm|ogg)$/i.test(u.pathname)?{provider:"file",media:register({url:raw,kind:"video",source:{kind:"page",id:item.id,property:"VideoUrl"},owner:{type:"journey",locale:item.language,slug:item.slug},alt:item.title})}:{provider:"external",url:u.toString()};
    }catch{/* A published video with no usable player still retains its poster/metadata. */}
    const key=parsed?.provider==="file"?"file:"+raw:parsed?JSON.stringify(parsed):"unavailable:"+item.id,old=videos.get(key);
    if(old)old.owners.push(item);else videos.set(key,{owners:[item],video:parsed,cover:item});
  }
  for(const [key,value]of videos){const covers=[...value.owners].sort((a,b)=>Number(b.language===locale)-Number(a.language===locale)||a.id.localeCompare(b.id));const cover=covers.find(x=>x.coverImageUrl)||value.cover;append("video:"+key,"video",value.owners,cover.coverImageUrl,cover.coverWidth,cover.coverHeight,undefined,value.video,cover.id,{type:"journey",locale:cover.language,slug:cover.slug});}
  const sequences=new Map<string,Map<string,number>>();
  for(const [albumId,members]of albumMembers){const ordered=[...members].sort(([idA,orderA],[idB,orderB])=>orderA-orderB||idA.localeCompare(idB));sequences.set(albumId,new Map(ordered.map(([id],index)=>[id,index+1])));}
  for(const item of items){item.memberships=item.memberships.map(m=>({...m,sequence:sequences.get(m.journeyId)!.get(item.mediaId)!}));item.albumSequence=item.memberships[0].sequence;}
  items.sort(compareDate);
  return {items,revision:digest(items).slice(0,32)};
}
function primary(item:GalleryMediaItem) {return item.memberships.find(m=>m.journeyId===item.primaryMembershipId)!;}
function compareDate(a:GalleryMediaItem,b:GalleryMediaItem) {
  if(a.groupMonth==="undated"&&b.groupMonth!=="undated")return 1;if(b.groupMonth==="undated"&&a.groupMonth!=="undated")return -1;
  const at=a.capturedAt||a.capturedDate||primary(a).date||"",bt=b.capturedAt||b.capturedDate||primary(b).date||"";
  return b.groupMonth.localeCompare(a.groupMonth)||bt.localeCompare(at)||primary(a).journeyId.localeCompare(primary(b).journeyId)||primary(a).order-primary(b).order||a.mediaId.localeCompare(b.mediaId);
}
function albumMembership(item:GalleryMediaItem,id:string) {return item.memberships.find(m=>m.locale===item.contentLocale&&(m.journeyId===id||m.slug===id));}
function filtered(snapshot:GallerySnapshot,q:GalleryQuery,includeMonth=true) {
  const search=q.q.toLocaleLowerCase();
  const list=snapshot.items.filter(item=>(q.kind==="all"||item.kind===q.kind)&&(!q.albumId||albumMembership(item,q.albumId))&&(!includeMonth||!q.month||item.groupMonth===q.month)&&(!search||[item.title,item.caption,item.location,item.shootingNote,item.capturedAt,item.capturedDate,item.groupMonth,...item.memberships.filter(m=>m.locale===item.contentLocale).flatMap(m=>[m.title,m.place,m.summary,m.date])].filter(Boolean).join(" ").toLocaleLowerCase().includes(search)));
  return q.sort==="album"&&q.albumId?list.sort((a,b)=>(albumMembership(a,q.albumId!)?.order ?? 0)-(albumMembership(b,q.albumId!)?.order ?? 0)||a.mediaId.localeCompare(b.mediaId)):list;
}
function queryKey(q:GalleryQuery) {return digest({...q,cursor:null,limit:null}).slice(0,24);}
function cursor(revision:string,key:string,offset:number){return Buffer.from(JSON.stringify({v:1,r:revision,q:key,o:offset})).toString("base64url");}
function offsetFor(q:GalleryQuery,revision:string) {
  if(!q.cursor)return 0;
  try{const value=JSON.parse(Buffer.from(q.cursor,"base64url").toString("utf8"));if(value.v!==1||value.r!==revision||value.q!==queryKey(q))throw new GalleryError(409,"cursor_stale","The gallery changed; restart this query");if(!Number.isSafeInteger(value.o)||value.o<0)throw new Error();return value.o as number;}catch(error){if(error instanceof GalleryError)throw error;throw new GalleryError(400,"invalid_cursor","Invalid gallery cursor");}
}
function navigationFor(snapshot:GallerySnapshot,q:GalleryQuery):GalleryNavigationMonth[] {
  const list=filtered(snapshot,{...q,month:null,albumId:null,cursor:null,sort:"date"});
  const months=new Map<string,{key:string;count:number;targetMediaId:string;albums:Map<string,GalleryNavigationAlbum>}>();
  for(const item of list){
    let month=months.get(item.groupMonth);
    if(!month){month={key:item.groupMonth,count:0,targetMediaId:item.mediaId,albums:new Map()};months.set(item.groupMonth,month);}
    month.count++;
    for(const member of item.memberships.filter(m=>m.locale===item.contentLocale)){
      const album=month.albums.get(member.journeyId);
      if(album)album.count++;
      else month.albums.set(member.journeyId,{id:member.journeyId,slug:member.slug,title:member.title,locale:member.locale,count:1,targetMediaId:item.mediaId});
    }
  }
  return [...months.values()].map(month=>({...month,albums:[...month.albums.values()]}));
}
export function galleryPage(snapshot:GallerySnapshot,input:GalleryQueryInput={}):GalleryPage {
  const q=normalizeGalleryQuery(input),all=filtered(snapshot,q,false),selected=q.month?all.filter(x=>x.groupMonth===q.month):all;
  const start=offsetFor(q,snapshot.revision);if(start>selected.length)throw new GalleryError(409,"cursor_stale","Gallery cursor is outside the result");
  const items=selected.slice(start,start+q.limit),end=start+items.length;
  const months=new Map<string,number>(),albums=new Map<string,{id:string;slug:string;title:string;count:number}>();
  for(const item of all){months.set(item.groupMonth,(months.get(item.groupMonth)||0)+1);for(const m of item.memberships.filter(m=>m.locale===item.contentLocale)){const old=albums.get(m.journeyId);albums.set(m.journeyId,{id:m.journeyId,slug:m.slug,title:m.title,count:(old?.count||0)+1});}}
  return {items,query:q,revision:snapshot.revision,page:{nextCursor:end<selected.length?cursor(snapshot.revision,queryKey(q),end):null,hasMore:end<selected.length,total:selected.length},facets:{months:[...months].sort(([a],[b])=>a==="undated"?1:b==="undated"?-1:b.localeCompare(a)).map(([key,count])=>({key,count})),albums:[...albums.values()].sort((a,b)=>a.id.localeCompare(b.id)),navigation:navigationFor(snapshot,q)}};
}
export function locateGalleryMedia(snapshot:GallerySnapshot,mediaId:string,input:GalleryQueryInput={}):GalleryMediaLocation|null {
  const item=snapshot.items.find(x=>x.mediaId===mediaId);if(!item)return null;
  const initial=normalizeGalleryQuery({...input,cursor:null}),q=normalizeGalleryQuery({...initial,month:initial.month || (initial.albumId?null:item.groupMonth)});
  const list=filtered(snapshot,q),position=list.findIndex(x=>x.mediaId===mediaId);if(position<0)return null;
  const start=Math.floor(position/q.limit)*q.limit;
  const page=galleryPage(snapshot,{...q,cursor:start?cursor(snapshot.revision,queryKey(q),start):null});
  return {item,page,position,total:list.length,previousMediaId:list.length>1?list[(position+list.length-1)%list.length].mediaId:null,nextMediaId:list.length>1?list[(position+1)%list.length].mediaId:null,scope:{month:q.month,albumId:q.albumId,revision:snapshot.revision}};
}
