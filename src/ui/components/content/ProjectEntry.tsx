import type { Product, Locale } from "@/types";
import { ContentImage } from "../data-display/ContentImage";
import { IntentPrefetchLink as Link } from "../navigation/IntentPrefetchLink";
import { Icon } from "../icons/Icon";
import { formatYearMonth, productStatusInfo, ui } from "@/ui/content/static-site-content";

export function ProjectEntry({ product, lang, catalog = false }: { product: Product; lang: Locale; catalog?: boolean }) {
  const href = `/product/${product.slug}`;
  const visit = product.url && /^https?:\/\/.+\..+/.test(product.url) ? product.url : null;
  return <article className={`coast-project-entry${catalog ? " coast-project-catalog-entry" : ""}`}>
    <Link className="coast-project-cover" href={href} aria-label={product.name}>
      {product.coverImage ? <ContentImage src={product.coverImage} alt={product.coverAlt || product.name} fill unoptimized sizes={catalog ? "(max-width:800px) 88vw, 38vw" : "(max-width:600px) 88vw, 42vw"} style={{ objectFit: "contain" }} /> : <span className="coast-project-placeholder">{product.name}</span>}
      <span className="coast-project-cover-mark" aria-hidden="true"><Icon name="arrow-up-right" size={16} /></span>
    </Link>
    <div className="coast-project-copy"><div className="coast-entry-meta"><span className="coast-status" data-status={product.status}><i aria-hidden="true" />{productStatusInfo[product.status].label[lang]}</span>{product.date ? <time dateTime={product.date}>{formatYearMonth(product.date)}</time> : null}</div>
      <h3><Link href={href}>{product.name}</Link></h3><p>{product.description}</p>
      <div className="coast-tags">{product.tags.map(tag => <span className="coast-tag" key={tag}>{tag}</span>)}</div>
      <div className="coast-project-actions"><Link href={href}>{ui.detail[lang]}<Icon name="arrow-right" size={17} /></Link>{visit ? <a href={visit} target="_blank" rel="noopener noreferrer">{ui.visit[lang]}<Icon name="external-link" size={15} /></a> : null}</div>
    </div>
  </article>;
}
