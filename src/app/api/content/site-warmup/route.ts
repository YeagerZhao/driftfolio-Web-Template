import { siteWarmupResponse } from "@/server/content/site-warmup";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return siteWarmupResponse(request);
}
