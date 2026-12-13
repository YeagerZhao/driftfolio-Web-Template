import { getJourneyGalleryMetadata } from "@/server/content/gallery";
import { galleryQueryFromUrl, galleryJson, galleryHttpError } from "@/server/content/gallery-http";
export const runtime="nodejs";
export async function GET(request:Request,{params}:{params:Promise<{mediaId:string}>}) {
  try{const {mediaId}=await params;const item=await getJourneyGalleryMetadata(mediaId,galleryQueryFromUrl(request));return item?galleryJson(item):galleryJson({error:{code:"media_not_found",message:"This media is unavailable"}},404);}catch(error){return galleryHttpError(error);}
}
