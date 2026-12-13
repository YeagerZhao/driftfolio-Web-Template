/** Return content domains affected by these public route paths. */
export function getRevalidateDomains(paths: string[]): string[] {
  const domains = new Set<string>();
  for (const path of paths) {
    if (path === "/api/posts") { domains.add("blog"); continue; }
    if (path === "/api/products") { domains.add("product"); continue; }
    const parts = path.split("/").filter(Boolean);
    if (parts.length <= 1) return ["all"];
    const domain = parts[1];
    if (["blog", "product", "journey", "about"].includes(domain)) domains.add(domain);
  }
  return [...domains];
}

/** Related HTML paths are expanded independently of the original cache domains. */
export function getRelatedRevalidatePaths(paths: string[]): string[] {
  const related = new Set<string>([...paths, "/sitemap.xml"]);
  const domains = getRevalidateDomains(paths);
  if (domains.includes("all")) {
    for (const locale of ["zh", "en"]) for (const section of ["", "/blog", "/product", "/journey", "/about"]) related.add(`/${locale}${section}`);
  } else {
    for (const path of paths) {
      const [locale, section] = path.split("/").filter(Boolean);
      if (["zh", "en"].includes(locale) && ["blog", "product", "journey", "about"].includes(section)) {
        related.add(`/${locale}`);
        related.add(`/${locale}/${section}`);
      }
    }
  }
  return [...related];
}
