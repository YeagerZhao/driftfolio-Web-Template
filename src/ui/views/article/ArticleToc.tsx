"use client";
import { useEffect, useRef, useState } from "react";

export type TocEntry = { id: string; text: string; level?: number };

export function ArticleToc({ entries, label }: { entries: TocEntry[]; label: string }) {
  const [active, setActive] = useState(entries[0]?.id || "");
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const targets = entries.map((entry) => document.getElementById(entry.id)).filter((el): el is HTMLElement => Boolean(el));
    let scheduled = 0;
    const update = () => {
      scheduled = 0;
      const threshold = Math.min(window.innerHeight * 0.25, 180);
      const passed = targets.filter((el) => el.getBoundingClientRect().top <= threshold);
      setActive((passed.at(-1) || targets[0])?.id || "");
    };
    const onScroll = () => { if (!scheduled) scheduled = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(scheduled);
    };
  }, [entries]);
  useEffect(() => {
    const follow = () => {
      const nav = navRef.current;
      const link = nav?.querySelector<HTMLElement>('[aria-current="location"]');
      if (!nav || !link || nav.clientHeight === 0) return;
      const viewport = nav.getBoundingClientRect(), item = link.getBoundingClientRect();
      // Keep the current item's center at the upper golden-ratio point.
      const desired = nav.scrollTop + (item.top + item.bottom) / 2 - viewport.top - nav.clientHeight * 0.382;
      const top = Math.max(0, Math.min(nav.scrollHeight - nav.clientHeight, desired));
      if (Math.abs(top - nav.scrollTop) < 1) return;
      const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
      nav.scrollTo({ top, behavior });
    };
    follow();
    window.addEventListener("resize", follow);
    return () => window.removeEventListener("resize", follow);
  }, [active]);
  if (!entries.length) return null;
  return (
    <nav ref={navRef} aria-label={label} className="article-toc">
      <div className="article-toc-heading"><span>{label}</span></div>
      {entries.map((entry) => {
        const current = entry.id === active;
        return <a key={entry.id} href={"#" + entry.id} aria-current={current ? "location" : undefined} className={["article-toc-link", entry.level === 3 ? "is-subsection" : "", current ? "is-active" : ""].join(" ")}>
          <span aria-hidden="true" className="article-toc-rule" /><span className="article-toc-text">{entry.text}</span>
        </a>;
      })}
    </nav>
  );
}
