import type { AboutData, ContentSummary, JourneySummary, JourneyDetail, Locale, MediaRef, PhotoRef, SeoFields, Tone, TranslationRef } from "@notion-site/contracts";
import type { AboutProfile, AboutTimelineItem, AboutHighlight, JourneyItem, JourneyPhoto } from "@/types/content";
import type { ContentItem } from "../notion/types";
import type { MediaInput, MediaOwner } from "./source-types";
import { publicId, videoReference } from "./normalize";

export type RegisterMedia=(input:MediaInput)=>MediaRef;
export function translationsFor(slug:string,routes:ReadonlyArray<{slug:string;locale:string}>):TranslationRef[]{
  const translations=new Map<Locale,string>();
  for(const route of routes)if(route.slug===slug && (route.locale==="zh"||route.locale==="en"))translations.set(route.locale,route.slug);
  return [...translations].sort(([a],[b])=>a.localeCompare(b)).map(([locale,value])=>({locale,slug:value}));
}
export function contentSummary(item:ContentItem,translations:TranslationRef[],register:RegisterMedia):ContentSummary{
  const owner:MediaOwner={type:item.type,locale:item.language,slug:item.slug};
  const common={id:publicId("content",`${item.type}:${item.language}:${item.slug}`),locale:item.language,slug:item.slug,title:item.title,summary:item.summary,publishedAt:item.date || null,updatedAt:item.lastModified || null,tags:[...new Set(item.tags)],category:item.category,featured:item.featured,
    cover:item.coverImage?register({url:item.coverImage,source:{kind:"page",id:item.id,property:"CoverImage"},owner,alt:item.coverAlt || item.title}):null,translations};
  return item.type==="blog"?{...common,type:"blog",product:null}:{...common,type:"product",product:{status:item.status,visitUrl:item.productUrl && /^https?:\/\//.test(item.productUrl)?item.productUrl:null,icon:item.icon?register({url:item.icon,source:{kind:"page",id:item.id,property:"Icon"},owner,alt:item.title}):null}};
}
export function journeySummary(item:JourneyItem,translations:TranslationRef[],register:RegisterMedia):JourneySummary{
  return {id:publicId("journey",`${item.language}:${item.slug}`),locale:item.language,slug:item.slug,type:item.type,title:item.title,date:item.date || null,updatedAt:null,year:item.year,month:item.month,place:item.place,summary:item.summary,
    cover:item.coverImageUrl?register({url:item.coverImageUrl,source:{kind:"page",id:item.id,property:"CoverImageUrl"},owner:{type:"journey",locale:item.language,slug:item.slug},alt:item.title,width:item.coverWidth,height:item.coverHeight}):null,
    coverOrientation:item.coverOrientation,translations};
}
export function contentSeo(item:ContentItem,summary:ContentSummary):SeoFields{return {title:item.seoTitle || item.title,description:item.seoDescription || item.summary,image:summary.cover,publishedAt:summary.publishedAt,updatedAt:summary.updatedAt};}
export function journeyModel(item:JourneyItem,summary:JourneySummary,photos:JourneyPhoto[],register:RegisterMedia):JourneyDetail{
  const common={...summary,feeling:item.feeling,shootingNote:item.shootingNote,seo:{title:item.title,description:item.summary || item.feeling,image:summary.cover,publishedAt:summary.date,updatedAt:summary.updatedAt}};
  if(item.type==="vlog"||item.type==="anime-edit"){
    const url=item.videoUrl || "";
    let file=false;
    try{const parsed=new URL(url);file=parsed.protocol==="https:"&&!parsed.username&&!parsed.password&&/\.(?:mp4|webm|ogg)$/i.test(parsed.pathname);}catch{/* Invalid URLs retain the existing unavailable-video behavior. */}
    const video=file?{provider:"file" as const,media:register({url,kind:"video",source:{kind:"page",id:item.id,property:"VideoUrl"},owner:{type:"journey",locale:item.language,slug:item.slug},alt:item.title})}:videoReference(url);
    return {...common,type:item.type,photos:[],video};
  }
  const owner:MediaOwner={type:"journey",locale:item.language,slug:item.slug};
  const list:PhotoRef[]=photos.filter(photo=>photo.published).map((photo,index)=>({id:publicId("photo",photo.id),name:photo.name,order:Math.max(0,photo.order),image:{...register({url:photo.imageUrl,source:{kind:"page",id:photo.id,property:"ImageUrl"},owner,alt:photo.alt || photo.caption || (item.title+" "+(index+1)),width:photo.width,height:photo.height}),...(photo.variants?{variants:photo.variants}:{})}}));
  return {...common,type:item.type,photos:list,video:null};
}
const tones=new Set(["default","muted","accent","info","success","warning","danger","gold","steel","olive","navy","terra"]);
export function aboutModel(locale:Locale,profile:AboutProfile|null,timeline:AboutTimelineItem[],highlights:AboutHighlight[]):AboutData{
  const tone=(value:string)=>(tones.has(value)?value:"accent") as Tone;
  return {locale,profile:profile?{id:publicId("about",profile.id),name:profile.name,headline:profile.headline,subheadline:profile.subheadline,intro:profile.intro}:null,
    timeline:timeline.map(item=>({id:publicId("about",item.id),title:item.title,periodStart:item.periodStart,periodEnd:item.periodEnd,place:item.place,description:item.description,tone:tone(item.tone),itemType:item.itemType})),
    highlights:highlights.map(item=>({id:publicId("about",item.id),title:item.title,periodStart:item.periodStart,periodEnd:item.periodEnd,description:item.description,tone:tone(item.tone),itemType:item.type})),
    seo:{title:locale==="zh"?"关于我":"About",description:profile?.headline || "About this site.",image:null,publishedAt:null,updatedAt:null}};
}
/** The original Notion query has already sorted dates; stable sort retains ties. */
export function homeSelection<Post,Product extends {featured?:boolean},Journey>(posts:Post[],products:Product[],journeys:Journey[]){
  return {posts:posts.slice(0,3),products:[...products].sort((a,b)=>Number(Boolean(b.featured))-Number(Boolean(a.featured))).slice(0,3),journeys:journeys.slice(0,2)};
}
