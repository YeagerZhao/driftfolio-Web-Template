import type { ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Icon } from "@/ui/components/icons/Icon";
import { SiteFooter } from "@/ui/components/profile/SiteFooter";
import { formatDisplayDate } from "@/ui/content/static-site-content";
import { ArticleToc, type TocEntry } from "./ArticleToc";

import { ArticleImage } from "./ArticleImage";

export async function ArticleDetailView({ backHref, title, date, tags, summary, cover, tocEntries, tocLabel, visitUrl, visitLabel, children }: {
  backHref: string; title: string; date?: string; tags: string[]; summary?: string;
  cover?: { url: string; alt?: string } | null; tocEntries: TocEntry[];
  tocLabel: string; visitUrl?: string | null; visitLabel?: string; children: ReactNode;
}) {
  const t = await getTranslations("common"), locale = await getLocale();
  return <div className="selectable coast-article-page">
    <div className="coast-article-layout">
      <aside className="coast-reading-rail"><Link href={backHref} className="coast-back-link"><Icon name="chevron-left" size={16} />{t("back")}</Link>
        <ArticleToc entries={tocEntries} label={tocLabel} />

      </aside>
      <article className="coast-reading-surface">
        <header className="coast-article-header">{date ? <time dateTime={date}>{formatDisplayDate(date)}</time> : null}<h1>{title}</h1>
          {summary ? <p className="coast-article-summary">{summary}</p> : null}
          {tags.length ? <div className="coast-tags">{tags.map(tag => <span className="coast-tag" key={tag}>{tag}</span>)}</div> : null}
          {visitUrl && visitLabel ? <a href={visitUrl} className="coast-button coast-project-visit" target="_blank" rel="noopener noreferrer">{visitLabel}<Icon name="external-link" size={16} /></a> : null}
        </header>
        {tocEntries.length > 0 && (
      <details className="mobile-toc">
        <summary>{tocLabel}</summary>
        <nav aria-label={tocLabel}>
          {tocEntries.map(entry => <a key={entry.id} data-level={entry.level} href={"#" + entry.id}>{entry.text}</a>)}
        </nav>
      </details>
    )}
        {cover ? <div className="coast-detail-cover"><ArticleImage src={cover.url} alt={cover.alt || title} fallbackWidth={1400} fallbackHeight={900} sizes="(max-width: 800px) calc(94vw - 40px), (max-width: 1100px) calc(94vw - 225px), (max-width: 1218px) calc(94vw - 264px), 880px" className="article-cover-image" cover /></div> : null}
        <div className="coast-article-content">{children}</div>
      </article>
    </div><SiteFooter lang={locale === "zh" ? "zh" : "en"} />
  </div>;
}
