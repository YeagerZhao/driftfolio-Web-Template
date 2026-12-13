export const siteConfig = {
  name: "Coastline",
  author: "Coastline",
  url: (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, ""),
  description: { zh: "我的个人站，收录文章、项目和旅途影像。", en: "A personal collection of writing, projects and photographs." },
  headline: { zh: "你好，\n我是小屿", en: "Hello,\nI’m Robin" },
  roles: { zh: ["写作者", "独立开发者", "旅行者"], en: ["Writer", "Developer", "Traveler"] },
  intro: { zh: "写下想法，分享作品，收藏沿途的风景。", en: "My writing, work and travels." },
  socialLinks: [] as Array<{ label: string; url: string }>,
};

export const navItems = [
  { key: "home", href: "/" },
  { key: "blog", href: "/blog" },
  { key: "product", href: "/product" },
  { key: "journey", href: "/journey" },
  { key: "about", href: "/about" },
] as const;
