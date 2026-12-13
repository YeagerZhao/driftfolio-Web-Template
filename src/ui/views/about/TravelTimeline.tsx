"use client";

import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/types";
import { Icon } from "@/ui/components/icons/Icon";

export function TravelTimeline({ title, items, lang }: { title: string; items: { id: string; period: string; title: string; description?: string }[]; lang: Locale }) {
  const strip = useRef<HTMLOListElement>(null);
  const [ends, setEnds] = useState({ start: true, end: false });
  useEffect(() => {
    const element = strip.current; if (!element) return;
    const update = () => { const start = element.scrollLeft <= 2, end = element.scrollLeft >= element.scrollWidth - element.clientWidth - 2; setEnds(old => old.start === start && old.end === end ? old : { start, end }); };
    update(); const observer = new ResizeObserver(update); observer.observe(element);
    element.addEventListener("scroll", update, { passive: true });
    return () => { observer.disconnect(); element.removeEventListener("scroll", update); };
  }, [items]);
  const move = (step: number) => { const element = strip.current; if (element) element.scrollBy({ left: step * Math.max(260, element.clientWidth * .82), behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }); };
  return <section className="coast-module coast-favorite" aria-labelledby="favorite-title">
    <header className="coast-module-heading"><h2 id="favorite-title">{title}</h2><div className="coast-travel-controls"><button type="button" onClick={() => move(-1)} disabled={ends.start} aria-label={lang === "zh" ? "上一组记录" : "Previous entries"} aria-controls="favorite-records"><Icon name="arrow-left" size={18} /></button><button type="button" onClick={() => move(1)} disabled={ends.end} aria-label={lang === "zh" ? "下一组记录" : "Next entries"} aria-controls="favorite-records"><Icon name="arrow-right" size={18} /></button></div></header>
    <ol className="coast-travel-notes" ref={strip} id="favorite-records" tabIndex={0} aria-labelledby="favorite-title">{items.map(item => <li key={item.id} className="coast-travel-note"><p className="coast-travel-period">{item.period}</p><h3>{item.title}</h3>{item.description ? <p>{item.description}</p> : null}</li>)}</ol>
  </section>;
}
