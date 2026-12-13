import type { BlogPost, Locale } from "@/types";
import { ContentImage } from "../data-display/ContentImage";
import { IntentPrefetchLink as Link } from "../navigation/IntentPrefetchLink";
import { Icon } from "../icons/Icon";
import { formatDisplayDate } from "@/ui/content/static-site-content";
import { blogCategoryLabel } from "@/shared/blog-categories.mjs";

/** Writing is the explicit 4px / warm-note exception to the new square surfaces. */
export function WritingEntry({ post, lang }: { post: BlogPost; lang: Locale }) {
  const tags = post.tags.map(tag => blogCategoryLabel(tag, lang));
  return <article className="coast-writing-entry">
    <div className="coast-writing-content">
      <div className="coast-entry-meta"><time dateTime={post.date}>{formatDisplayDate(post.date)}</time>{tags[0] ? <span>{tags[0]}</span> : null}</div>
      <h3><Link href={`/blog/${post.slug}`}>{post.title}</Link></h3><p>{post.summary}</p>
      <div className="coast-entry-bottom"><span>{tags.slice(1).join(" / ")}</span><Link href={`/blog/${post.slug}`} aria-label={`${lang === "zh" ? "阅读：" : "Read: "}${post.title}`}><Icon name="arrow-up-right" size={18} /></Link></div>
    </div>
    {post.coverImage ? <Link className="coast-writing-cover" href={`/blog/${post.slug}`} tabIndex={-1} aria-hidden="true"><ContentImage src={post.coverImage} alt="" fill unoptimized sizes="145px" style={{ objectFit: "cover" }} /></Link> : null}
  </article>;
}
