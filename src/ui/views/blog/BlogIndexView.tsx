"use client";

import { useMemo, useRef, useState } from "react";
import type { BlogPost, Locale } from "@/types";
import { IndexHeader } from "@/ui/components/layout/IndexHeader";
import { WritingEntry } from "@/ui/components/content/WritingEntry";
import { SiteFooter } from "@/ui/components/profile/SiteFooter";
import { ui } from "@/ui/content/static-site-content";
import { blogCategoryLabel } from "@/shared/blog-categories.mjs";

export function BlogIndexView({ lang, posts }: { lang: Locale; posts: BlogPost[] }) {
  const [query, setQuery] = useState(""), [activeTag, setActiveTag] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const tags = useMemo(() => [null, ...new Set(posts.flatMap(post => post.tags))], [posts]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return posts.filter(post => (activeTag === null || post.tags.includes(activeTag)) && (!q || `${post.title} ${post.summary} ${post.tags.join(" ")} ${post.tags.map(tag => blogCategoryLabel(tag, lang)).join(" ")}`.toLowerCase().includes(q)));
  }, [activeTag, posts, query, lang]);
  const reset = () => { setQuery(""); setActiveTag(null); input.current?.focus(); };
  return <div className="coast-container coast-index-page">
    <IndexHeader art="blog" title="My Blog" description={lang === "zh" ? "文章、笔记与动手实践。" : "Notes, essays and practical guides."} query={query} onQuery={setQuery} placeholder={ui.search[lang]} clearLabel={lang === "zh" ? "清空搜索" : "Clear search"} inputRef={input} count={lang === "zh" ? `${filtered.length} 篇文章` : `${filtered.length} articles`} />
    <div className="coast-blog-layout">
      <aside className="coast-filter-rail" aria-label={lang === "zh" ? "文章标签" : "Article tags"}><h2>{lang === "zh" ? "标签" : "Tags"}</h2><div>{tags.map(tag => <button type="button" key={tag === null ? "all" : `tag:${tag}`} aria-pressed={activeTag === tag} onClick={() => setActiveTag(tag)}><span>{tag === null ? ui.all[lang] : blogCategoryLabel(tag, lang)}</span><span>{tag === null ? posts.length : posts.filter(post => post.tags.includes(tag)).length}</span></button>)}</div></aside>
      <div className="coast-blog-results">
        {(query || activeTag !== null) ? <button className="coast-clear-filters" type="button" onClick={reset}>{lang === "zh" ? "清空筛选" : "Clear filters"}</button> : null}
        {filtered.length ? <div className="coast-writing-list">{filtered.map(post => <WritingEntry key={post.id} post={post} lang={lang} />)}</div> : <div className="coast-empty-state"><h2>{ui.noResult[lang]}</h2><p>{lang === "zh" ? "换一个关键词，或清空筛选查看全部内容。" : "Try another keyword, or clear your filters."}</p><button className="coast-button" type="button" onClick={reset}>{lang === "zh" ? "清空筛选" : "Clear filters"}</button></div>}
        {filtered.length ? <p className="coast-end-note">{ui.allLoaded[lang]}</p> : null}
      </div>
    </div><SiteFooter lang={lang} />
  </div>;
}
