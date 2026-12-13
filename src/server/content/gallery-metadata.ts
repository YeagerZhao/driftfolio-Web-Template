import { GalleryError } from "./gallery-core";
import { secureMediaTransport, type MediaTransport } from "../images/transport";

export interface ImageDimensions {width:number|null;height:number|null}
const positive=(value:unknown)=>{const n=Number(value);return Number.isSafeInteger(n)&&n>0&&n<=100000?n:null;};
/** Only a source already resolved from the published gallery may be passed here.
 * OSS image/info returns bounded JSON metadata, never the original image bytes. */
export async function probePublicImageMetadata(source:string,transport:MediaTransport=secureMediaTransport):Promise<ImageDimensions>{
  const url=new URL(source);
  if(url.protocol!=="https:"||url.username||url.password||(url.port&&url.port!=="443")||!/(?:^|\.)oss(?:-[a-z0-9-]+)?\.aliyuncs\.com$/i.test(url.hostname))return {width:null,height:null};
  url.searchParams.set("x-oss-process","image/info");
  const response=await transport(url,undefined,3000);
  if(response.status!==200){await response.body?.cancel();throw new GalleryError(503,"metadata_unavailable","Image metadata is unavailable");}
  if(Number(response.headers.get("content-length"))>65536){await response.body?.cancel();throw new GalleryError(503,"metadata_unavailable","Image metadata exceeds its budget");}
  if(!response.body)throw new GalleryError(503,"metadata_unavailable","Image metadata is unavailable");
  const reader=response.body.getReader(),parts:Uint8Array[]=[];let size=0;
  try{for(;;){const next=await reader.read();if(next.done)break;size+=next.value.byteLength;if(size>65536){await reader.cancel();throw new GalleryError(503,"metadata_unavailable","Image metadata exceeds its budget");}parts.push(next.value);}}finally{reader.releaseLock();}
  try{
    const data=JSON.parse(Buffer.concat(parts,size).toString("utf8")) as Record<string,unknown>;
    const value=(key:string)=>{const field=data[key];return field&&typeof field==="object"?(field as {value?:unknown}).value:field;};
    let width=positive(value("ImageWidth")),height=positive(value("ImageHeight"));
    const orientation=Number(value("Orientation"));if(orientation>=5&&orientation<=8)[width,height]=[height,width];
    return {width,height};
  }catch(error){if(error instanceof GalleryError)throw error;throw new GalleryError(503,"metadata_unavailable","Image metadata is invalid");}
}
