import { getJourneyGalleryPage } from "@/server/content/gallery";
import { galleryQueryFromUrl, galleryJson, galleryHttpError } from "@/server/content/gallery-http";
export const runtime="nodejs";
export async function GET(request:Request) {
  try{return galleryJson(await getJourneyGalleryPage(galleryQueryFromUrl(request)));}catch(error){return galleryHttpError(error);}
}
