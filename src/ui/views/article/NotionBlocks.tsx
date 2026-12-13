import { Fragment, type ReactNode } from "react";
import Image from "next/image";
import { documentToc, inlineText, type DocNode, type Inline, type MediaRef, type VideoRef } from "@notion-site/contracts";

/** Kept as a public helper for callers that still hold an old fragment. */
export function anchorId(id: string) { return id.replace(/-/g, ""); }

export function withoutPageTitle(blocks: DocNode[], title: string): DocNode[] {
  const first = blocks[0];
  const text = first?.type === "heading" ? inlineText(first.content) : "";
  const normalize = (value: string) => value.replace(/\s+/g, "").toLowerCase();
  return text && normalize(text) === normalize(title) ? blocks.slice(1) : blocks;
}

export function extractTocEntries(blocks: DocNode[]): Array<{ id: string; text: string; level: number }> {
  return documentToc(blocks).map(({ id, title, level }) => ({ id, text: title, level }));
}

function InlineContent({ value }: { value: Inline[] }) {
  return <>{value.map((item, index) => {
    if (item.type === "link") return <a key={index} href={item.href} target={item.href.startsWith("#") ? undefined : "_blank"} rel={item.href.startsWith("#") ? undefined : "noopener noreferrer"}><InlineContent value={item.children} /></a>;
    if (item.type === "inlineEquation") return <code key={index}>{item.expression}</code>;
    let content: ReactNode = item.text;
    const marks = item.marks || [];
    if (marks.includes("code")) content = <code>{content}</code>;
    if (marks.includes("bold")) content = <strong>{content}</strong>;
    if (marks.includes("italic")) content = <em>{content}</em>;
    if (marks.includes("strikethrough")) content = <s>{content}</s>;
    if (marks.includes("underline")) content = <u>{content}</u>;
    return <Fragment key={index}>{content}</Fragment>;
  })}</>;
}

/** Zero-height aliases preserve previously shared fragments without changing layout. */
function LegacyAnchors({ node }: { node: DocNode }) {
  // Only headings exposed fragment ids in the previous reading HTML. Sibling
  // anchors would change first-child and adjacent margins in the stylesheet.
  if (node.type !== "heading") return null;
  return <>{node.legacyAnchors?.filter((id) => id !== node.id).map((id) => <span key={id} id={id} aria-hidden="true" style={{ display: "block", height: 0, scrollMarginTop: "calc(var(--nav-h) + 36px)" }} />)}</>;
}

function Children({ nodes }: { nodes: DocNode[] }) {
  return <>{nodes.map((node) => <Fragment key={node.id}><RenderNode node={node} /></Fragment>)}</>;
}

function FileLink({ title, url, caption }: { title: string; url: string; caption: Inline[] }) {
  const text = inlineText(caption);
  return <a className="notion-file-card" href={url} target="_blank" rel="noopener noreferrer"><span>{title}</span>{text ? <small>{text}</small> : <small>{url}</small>}</a>;
}

function videoWatchUrl(video: VideoRef): string {
  switch (video.provider) {
    case "bilibili": return `https://www.bilibili.com/video/${video.videoId}`;
    case "youtube": return `https://www.youtube.com/watch?v=${video.videoId}`;
    case "file": return video.media.url;
    case "external": return video.url;
  }
}

function ImageContent({ media, caption }: { media: MediaRef; caption: Inline[] }) {
  const text = inlineText(caption);
  return <figure><Image src={media.url} alt={media.alt || text || "Notion image"} width={media.width || 1200} height={media.height || 760} sizes="(max-width: 920px) 90vw, 760px" referrerPolicy="no-referrer" unoptimized />{text ? <figcaption><InlineContent value={caption} /></figcaption> : null}</figure>;
}

function RenderNode({ node }: { node: DocNode }): ReactNode {
  const aliases = <LegacyAnchors node={node} />;
  switch (node.type) {
    case "heading": {
      const Heading = node.level === 3 ? "h3" : "h2";
      return <><Heading id={node.id} tabIndex={-1}>{aliases}<InlineContent value={node.content} /></Heading><Children nodes={node.children} /></>;
    }
    case "paragraph":
      return <>{aliases}<p>{node.content.length ? <InlineContent value={node.content} /> : "\u00a0"}</p><Children nodes={node.children} /></>;
    case "list": {
      const List = node.ordered ? "ol" : "ul";
      return <>{aliases}<List start={node.ordered ? node.start : undefined}>{node.items.map((item) => <li key={item.id}><InlineContent value={item.content} /><Children nodes={item.children} /></li>)}</List></>;
    }
    case "taskList":
      return <>{aliases}{node.items.map((item) => <Fragment key={item.id}><p className={`notion-todo${item.checked ? " is-checked" : ""}`}><input type="checkbox" checked={item.checked} readOnly /><span><InlineContent value={item.content} /></span></p><Children nodes={item.children} /></Fragment>)}</>;
    case "quote":
      return <>{aliases}<blockquote>{node.content?.length ? <InlineContent value={node.content} /> : null}<Children nodes={node.children} /></blockquote></>;
    case "callout":
      return <>{aliases}<aside className="notion-callout">{node.icon ? <div className="notion-callout-icon" aria-hidden="true">{node.icon}</div> : null}<div className="notion-callout-body"><p><InlineContent value={node.content} /></p><Children nodes={node.children} /></div></aside></>;
    case "details":
      return <>{aliases}<details className="notion-toggle"><summary><InlineContent value={node.summary} /></summary>{node.children.length ? <div className="notion-toggle-body"><Children nodes={node.children} /></div> : null}</details></>;
    case "code": {
      const language = node.language || "plaintext";
      return <>{aliases}<pre data-language={language}><code className={`language-${language}`}>{node.code}</code></pre></>;
    }
    case "image": return <>{aliases}<ImageContent media={node.image} caption={node.caption} /></>;
    case "table":
      return <>{aliases}<div className="notion-table-wrap"><table className="notion-table"><tbody>{node.rows.map((row, rowIndex) => <tr key={row.id}>{row.cells.map((cell, cellIndex) => {
        const isHeader = (node.hasColumnHeader && rowIndex === 0) || (node.hasRowHeader && cellIndex === 0);
        const Cell = isHeader ? "th" : "td";
        return <Cell key={`${row.id}-${cellIndex}`} scope={isHeader ? (rowIndex === 0 ? "col" : "row") : undefined}><InlineContent value={cell} /></Cell>;
      })}</tr>)}</tbody></table></div></>;
    case "columns":
      return <>{aliases}<div className="notion-columns">{node.columns.map((column) => <div key={column.id} className="notion-column"><LegacyAnchors node={column} /><Children nodes={column.children} /></div>)}</div></>;
    case "column": return <>{aliases}<div className="notion-column"><Children nodes={node.children} /></div></>;
    case "group": return <>{aliases}<div className="notion-synced-block"><Children nodes={node.children} /></div></>;
    case "linkCard": return <>{aliases}<a className="notion-bookmark" href={node.href} target="_blank" rel="noopener noreferrer">{node.href}</a></>;
    case "file": return <>{aliases}<FileLink title={node.title} url={node.file.url} caption={node.caption} /></>;
    case "video": {
      if (node.video.provider !== "file") return <>{aliases}<FileLink title="Video" url={videoWatchUrl(node.video)} caption={node.caption} /></>;
      return <>{aliases}<figure className="notion-media"><video controls preload="metadata" src={node.video.media.url} />{inlineText(node.caption) ? <figcaption><InlineContent value={node.caption} /></figcaption> : null}</figure></>;
    }
    case "audio": return <>{aliases}<figure className="notion-media"><audio controls preload="metadata" src={node.audio.url} />{inlineText(node.caption) ? <figcaption><InlineContent value={node.caption} /></figcaption> : null}</figure></>;
    case "equation": return <>{aliases}<pre className="notion-equation"><code>{node.expression}</code></pre></>;
    case "divider": return <>{aliases}<hr /></>;
    case "reference": return <>{aliases}<div className="notion-reference-card"><span>{node.kind === "page" ? "Page" : "Database"}</span><strong>{node.title || "Untitled"}</strong></div></>;
    case "tocHint": return <>{aliases}<div className="notion-reference-card"><span>Table of contents</span><strong>{node.label}</strong></div></>;
    case "unsupported": return <>{aliases}<div className="notion-unsupported">{node.message}</div></>;
  }
}

/** Transitional name; the input is the independent content AST, never CMS blocks. */
export function NotionBlocks({ blocks }: { blocks: DocNode[] }) {
  return <div className="notion-blocks"><Children nodes={blocks} /></div>;
}

export const DocumentRenderer = NotionBlocks;
