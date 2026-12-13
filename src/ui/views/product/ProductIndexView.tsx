"use client";

import { useMemo, useRef, useState } from "react";
import type { Product, Locale } from "@/types";
import { IndexHeader } from "@/ui/components/layout/IndexHeader";
import { ProjectEntry } from "@/ui/components/content/ProjectEntry";
import { SiteFooter } from "@/ui/components/profile/SiteFooter";
import { ui } from "@/ui/content/static-site-content";

export function ProductIndexView({ lang, products }: { lang: Locale; products: Product[] }) {
  const [query, setQuery] = useState(""); const input = useRef<HTMLInputElement>(null);
  const filtered = useMemo(() => { const q = query.trim().toLowerCase(); return q ? products.filter(product => `${product.name} ${product.description} ${product.tags.join(" ")}`.toLowerCase().includes(q)) : products; }, [products, query]);
  const reset = () => { setQuery(""); input.current?.focus(); };
  return <div className="coast-container coast-index-page">
    <IndexHeader art="product" title="My Product" description={lang === "zh" ? "作品与正在进行的尝试。" : "Selected work and experiments."} query={query} onQuery={setQuery} placeholder={ui.search[lang]} clearLabel={lang === "zh" ? "清空搜索" : "Clear search"} inputRef={input} count={lang === "zh" ? `${filtered.length} 个项目` : `${filtered.length} ${filtered.length===1?"project":"projects"}`} />
    {filtered.length ? <div className="coast-project-catalog">{filtered.map(product => <ProjectEntry key={product.id} product={product} lang={lang} catalog />)}</div> : <div className="coast-empty-state"><h2>{ui.noResult[lang]}</h2><button className="coast-button" type="button" onClick={reset}>{lang === "zh" ? "清空搜索" : "Clear search"}</button></div>}
    {filtered.length ? <p className="coast-end-note">{ui.allLoaded[lang]}</p> : null}<SiteFooter lang={lang} />
  </div>;
}
