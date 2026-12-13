import type { BlogPost, JourneyItem, Product, Locale } from "@/types";
import { ContentImage } from "@/ui/components/data-display/ContentImage";
import { IntentPrefetchLink as Link } from "@/ui/components/navigation/IntentPrefetchLink";
import { SiteFooter } from "@/ui/components/profile/SiteFooter";
import { ProjectEntry } from "@/ui/components/content/ProjectEntry";
import { WritingEntry } from "@/ui/components/content/WritingEntry";
import { Icon } from "@/ui/components/icons/Icon";
import { SceneHero } from "@/ui/effects/SceneHero";
import { siteConfig } from "@/config/site";
import { ui } from "@/ui/content/static-site-content";

export function HomeView({ lang, posts, products, journeys }: { lang: Locale; posts: BlogPost[]; products: Product[]; journeys: JourneyItem[] }) {
  const section = (title: string, href: string) => <header className="coast-section-heading"><h2>{title}</h2><Link href={href}>{ui.viewAll[lang]}<Icon name="arrow-right" size={18} /></Link></header>;
  return <div className="coast-home">
    <SceneHero kind="coast" lang={lang} title={siteConfig.headline[lang]} tagline={siteConfig.intro[lang]}>
      <div className="coast-hero-roles">{siteConfig.roles[lang].map(role => <span key={role}>{role}</span>)}</div>
      <Link className="coast-button coast-hero-action" href="/about">{ui.more[lang]}<Icon name="arrow-up-right" size={18} /></Link>
    </SceneHero>
    <div className="coast-container coast-home-content">
      <section className="coast-section">{section(ui.recentProjects[lang], "/product")}<div className="coast-project-grid">{products.slice(0, 2).map(product => <ProjectEntry key={product.id} product={product} lang={lang} />)}</div></section>
      <section className="coast-section">{section(ui.recentPosts[lang], "/blog")}<div className="coast-writing-list">{posts.slice(0, 2).map(post => <WritingEntry key={post.id} post={post} lang={lang} />)}</div></section>
      <section className="coast-section">{section(ui.recentJourneys[lang], "/journey")}<div className="coast-home-journeys">{journeys.slice(0, 2).map(journey => <article key={journey.id}>
        <Link className="coast-home-journey-cover" href={`/journey?anchor=${encodeURIComponent(journey.id)}`}>
          {journey.coverImageUrl ? <ContentImage src={journey.coverImageUrl} alt={journey.title} fill unoptimized sizes="(max-width:600px) 88vw, 42vw" style={{ objectFit: "cover" }} /> : null}
          {journey.type === "vlog" || journey.type === "anime-edit" ? <span className="coast-video-label"><Icon name="film" size={16} />{journey.type === "vlog" ? "Vlog" : lang === "zh" ? "混剪" : "Edit"}</span> : null}
        </Link><div className="coast-entry-meta"><time dateTime={journey.date || undefined}>{journey.year}.{String(journey.month).padStart(2, "0")}</time><span>{journey.place}</span></div><h3><Link href={`/journey?anchor=${encodeURIComponent(journey.id)}`}>{journey.title}</Link></h3>
      </article>)}</div></section>
      <SiteFooter lang={lang} />
    </div>
  </div>;
}
