import { NextRequest } from "next/server";
import { proxyNotionImage } from "@/server/images/notion-image-proxy";

export const runtime="nodejs";

export async function GET(request: NextRequest) {
  return proxyNotionImage(request);
}
