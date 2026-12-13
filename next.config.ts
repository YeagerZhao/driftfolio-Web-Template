import type { NextConfig } from "next";
import path from "path";

const productionDomain = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL || (productionDomain ? "https://" + productionDomain : "http://localhost:3000");
const parsedSiteUrl = new URL(configuredSiteUrl);
if(!["http:","https:"].includes(parsedSiteUrl.protocol) || parsedSiteUrl.username || parsedSiteUrl.password || parsedSiteUrl.pathname !== "/" || parsedSiteUrl.search || parsedSiteUrl.hash) throw new Error("NEXT_PUBLIC_SITE_URL must be a plain HTTP(S) site origin");
if(process.env.CONTENT_SOURCE === "notion" && process.env.NODE_ENV === "production" && !process.env.NEXT_PUBLIC_SITE_URL && !productionDomain) throw new Error("Set NEXT_PUBLIC_SITE_URL before building a production Notion site");
const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_SITE_URL: parsedSiteUrl.origin },
  // 隐藏 Next.js 左下角的开发模式指示器（仅 dev 模式可见，生产环境本就没有）
  devIndicators: false,
  output: "standalone",
  outputFileTracingIncludes: { "/*": ["./examples/demo/**/*"] },
  transpilePackages: ["@notion-site/contracts"],
  // CMS prerendering is I/O-bound. Keep a single worker from flooding Notion.
  experimental: {
    staticGenerationMaxConcurrency: 1,
    staticGenerationMinPagesPerWorker: 100,
    staticGenerationRetryCount: 2,
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**.amazonaws.com" },
      { protocol: "https", hostname: "**.aliyuncs.com" },
      { protocol: "https", hostname: "**.notion.so" },
      { protocol: "https", hostname: "**.notionusercontent.com" },
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "**.hdslb.com" },
      { protocol: "https", hostname: "i.ytimg.com" },
      { protocol: "https", hostname: "img.youtube.com" },
    ],
  },
  // next-intl config for Turbopack
  turbopack: {
    resolveAlias: {
      "next-intl/config": "./src/i18n/request.ts",
    },
  },
  // next-intl config for Webpack
  webpack(config, { isServer, webpack }) {
    // Static server bundles also need the resolved IDs after the build process exits.
    if (isServer && process.env.NOTION_RESOLVED_SOURCES) {
      config.plugins.push(new webpack.DefinePlugin({
        "process.env.NOTION_RESOLVED_SOURCES": JSON.stringify(process.env.NOTION_RESOLVED_SOURCES),
      }));
    }
    config.resolve ??= {};
    config.resolve.alias ??= {};
    (config.resolve.alias as Record<string, string>)["next-intl/config"] =
      path.resolve(process.cwd(), "./src/i18n/request.ts");
    return config;
  },
};

export default nextConfig;
