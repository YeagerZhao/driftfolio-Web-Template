import { NextRequest, NextResponse } from "next/server";
import { getProducts } from "@/server/content";

export async function GET(request: NextRequest) {
  const rawLocale = request.nextUrl.searchParams.get("locale");
  const locale = rawLocale === "en" ? "en" : "zh";
  const products = await getProducts(locale);

  return NextResponse.json(products, {
    headers: {
      "Cache-Control": "public, max-age=0, must-revalidate",
    },
  });
}
