import { NextRequest, NextResponse } from "next/server";
import { getBlogPosts } from "@/server/content";

export async function GET(request: NextRequest) {
  const rawLocale = request.nextUrl.searchParams.get("locale");
  const locale = rawLocale === "en" ? "en" : "zh";
  const posts = await getBlogPosts(locale);

  return NextResponse.json(posts, {
    headers: {
      "Cache-Control": "public, max-age=0, must-revalidate",
    },
  });
}
