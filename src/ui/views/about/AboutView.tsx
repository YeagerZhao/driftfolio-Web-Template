import type { AboutHighlight, AboutProfile, AboutTimelineItem, Locale } from "@/types";
import { SiteFooter } from "@/ui/components/profile/SiteFooter";
import { ui } from "@/ui/content/static-site-content";
import { SceneHero } from "@/ui/effects/SceneHero";
import { AboutResumeAxis } from "./AboutResumeAxis";
import { TravelTimeline } from "./TravelTimeline";
import { ymd } from "./period-format";

function formatHighlightPeriod(start: string | null, end: string | null) {
  const s = ymd(start); if (!s) return ""; if (!end) return s;
  const e = ymd(end); if (!e || s === e) return s;
  return s.slice(0, 4) === e.slice(0, 4) ? `${s} – ${e.slice(5)}` : `${s} – ${e}`;
}
export function AboutView({ lang, profile, timeline, highlights }: { lang: Locale; profile: AboutProfile | null; timeline: AboutTimelineItem[]; highlights: AboutHighlight[] }) {
  const paragraphs = (profile?.intro || "").split(/\n{2,}/).filter(Boolean);
  const intro = paragraphs.length ? paragraphs : [lang === "zh" ? "个人介绍暂未提供。" : "The introduction is not available yet."];
  const sorted = [...highlights].sort((a, b) => (b.periodStart ? new Date(b.periodStart).getTime() : -Infinity) - (a.periodStart ? new Date(a.periodStart).getTime() : -Infinity));
  return <div className="coast-about">
    <SceneHero kind="moon" lang={lang} title={profile?.headline || profile?.name || "About"} tagline={profile?.subheadline}>
      <div className="coast-about-prose">{intro.map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div>
    </SceneHero>
    <div className="coast-container coast-about-content">
      <section className="coast-module coast-resume" aria-labelledby="resume-title"><h2 id="resume-title">{ui.eduWork[lang]}</h2><AboutResumeAxis items={timeline} lang={lang} /></section>
      <TravelTimeline title={ui.favorite[lang]} lang={lang} items={sorted.map(item => ({ id: item.id, period: formatHighlightPeriod(item.periodStart, item.periodEnd), title: item.title, description: item.description }))} />
      <SiteFooter lang={lang} />
    </div>
  </div>;
}
