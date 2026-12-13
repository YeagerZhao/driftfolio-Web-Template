import type { Doc, DocNode, Inline, InlineMark, MediaRef, VideoRef } from "@notion-site/contracts";
import { parseDocument } from "@notion-site/contracts";

import { hash } from "../images/resources";
import type { MediaOwner, MediaInput, SourceBlock } from "./source-types";

const object = (value: unknown): Record<string, unknown> => value && typeof value === "object" ? value as Record<string, unknown> : {};
const array = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const text = (value: unknown) => typeof value === "string" ? value : "";
export const publicId = (prefix: string, source: string) => `${prefix}_${hash(source).slice(0,24)}`;
const id = (source: string) => publicId("n", source);
const httpUrl = (value: string) => { try { const url = new URL(value); return ["http:","https:"].includes(url.protocol) && !url.username && !url.password ? url.toString() : null; } catch { return null; } };
export function richText(value: unknown): Inline[] {
  return array(value).map((raw): Inline => {
    const item = object(raw), equation = object(item.equation);
    if (item.type === "equation" && typeof equation.expression === "string") return { type: "inlineEquation", expression: equation.expression };
    const annotations = object(item.annotations);
    const marks = (["bold","italic","strikethrough","underline","code"] as InlineMark[]).filter(mark => annotations[mark] === true);
    const leaf = { type: "text" as const, text: text(item.plain_text) || text(object(item.text).content), ...(marks.length ? { marks } : {}) };
    const href = text(item.href) || text(object(object(item.text).link).url);
    return /^(https?:\/\/|mailto:|tel:|#).+/.test(href) ? { type: "link", href, children: [leaf] } : leaf;
  });
}
const plain = (value: unknown) => richText(value).map(x => x.type === "text" ? x.text : x.type === "inlineEquation" ? x.expression : x.children.map(y => y.type === "text" ? y.text : y.expression).join("")).join("");
const sourceUrl = (value: unknown) => { const data = object(value); return text(object(data.file).url) || text(object(data.external).url); };
export function videoReference(value: string): VideoRef {
  const safe = httpUrl(value);
  if (!safe) throw new Error("Published video has an invalid URL.");
  const url = new URL(safe);
  if (url.hostname === "bilibili.com" || url.hostname.endsWith(".bilibili.com")) {
    const match = url.pathname.match(/\/video\/(BV[A-Za-z0-9]{10}|av\d+)/i);
    if (match) return { provider: "bilibili", videoId: match[1], page: Math.max(1, Number(url.searchParams.get("p")) || 1) };
  }
  const youtube = url.hostname === "youtu.be" ? url.pathname.slice(1) : url.hostname === "youtube.com" || url.hostname.endsWith(".youtube.com") ? url.searchParams.get("v") || url.pathname.split("/").filter(Boolean).at(-1) : "";
  if (youtube && /^[A-Za-z0-9_-]{11}$/.test(youtube)) return { provider: "youtube", videoId: youtube };
  return { provider: "external", url: safe };
}
export interface DocumentOptions { title: string; owner: MediaOwner; registerMedia: (input: MediaInput) => MediaRef }
export function normalizeNotionDocument(input: SourceBlock[], options: DocumentOptions): Doc {
  const normalize = (value: string) => value.replace(/\s+/g, "").toLowerCase();
  const first = input[0];
  const blocks = first?.type === "heading_1" && normalize(plain(object(first.heading_1).rich_text)) === normalize(options.title) ? input.slice(1) : input;
  function base(block: SourceBlock) {
    const legacy = block.id.replace(/-/g, "");
    return { id: id(block.id), ...(block.type.startsWith("heading_") && legacy && /^[A-Za-z0-9_-]{1,128}$/.test(legacy) ? { legacyAnchors: [legacy] } : {}) };
  }
  function media(block: SourceBlock, kind: MediaRef["kind"], raw: unknown, caption: unknown): MediaRef {
    const url = sourceUrl(raw);
    if (!url) throw new Error("Published document has a missing media source.");
    return options.registerMedia({ url, owner: options.owner, source: { kind: "block", id: block.id }, kind, alt: plain(caption) || (kind === "image" ? "Image" : kind) });
  }
  function unsupported(block: SourceBlock): DocNode { return { ...base(block), type: "unsupported", message: "This content format is not available yet." }; }
  function convert(list: SourceBlock[]): DocNode[] {
    const out: DocNode[] = [];
    for (let i = 0; i < list.length; i++) {
      const block = list[i], data = object(block[block.type]), own = base(block), children = () => convert(block.children || []);
      if (block.type === "bulleted_list_item" || block.type === "numbered_list_item") {
        const grouped = [block];
        while (list[i+1]?.type === block.type) grouped.push(list[++i]);
        out.push({ id: id(`list:${block.id}`), type: "list", ordered: block.type === "numbered_list_item", items: grouped.map(item => ({ id: id(item.id), content: richText(object(item[item.type]).rich_text), children: convert(item.children || []) })) });
        continue;
      }
      if (block.type === "to_do") {
        const grouped = [block]; while (list[i+1]?.type === "to_do") grouped.push(list[++i]);
        out.push({ id: id(`tasks:${block.id}`), type: "taskList", items: grouped.map(item => ({ id: id(item.id), checked: object(item.to_do).checked === true, content: richText(object(item.to_do).rich_text), children: convert(item.children || []) })) });
        continue;
      }
      switch (block.type) {
        case "paragraph": out.push({ ...own, type: "paragraph", content: richText(data.rich_text), children: children() }); break;
        case "heading_1": case "heading_2": case "heading_3": out.push({ ...own, type: "heading", level: block.type === "heading_3" ? 3 : 2, content: richText(data.rich_text), children: children() }); break;
        case "quote": out.push({ ...own, type: "quote", content: richText(data.rich_text), children: children() }); break;
        case "callout": out.push({ ...own, type: "callout", tone: "default", icon: text(object(data.icon).emoji) || null, content: richText(data.rich_text), children: children() }); break;
        case "toggle": out.push({ ...own, type: "details", summary: richText(data.rich_text), children: children() }); break;
        case "code": out.push({ ...own, type: "code", language: text(data.language) || null, code: plain(data.rich_text), caption: richText(data.caption) }); break;
        case "image": out.push({ ...own, type: "image", image: media(block,"image",data,data.caption), caption: richText(data.caption) }); break;
        case "audio": out.push({ ...own, type: "audio", audio: media(block,"audio",data,data.caption), caption: richText(data.caption) }); break;
        case "video": {
          const video = data.type === "file" ? { provider: "file" as const, media: media(block,"video",data,data.caption) } : videoReference(sourceUrl(data));
          out.push({ ...own, type: "video", video, caption: richText(data.caption) }); break;
        }
        case "file": case "pdf": out.push({ ...own, type: "file", file: media(block,block.type,data,data.caption), title: text(data.name) || (block.type === "pdf" ? "PDF" : "File"), caption: richText(data.caption) }); break;
        case "table": {
          const rows = (block.children || []).filter(row => row.type === "table_row").map(row => ({ id: id(row.id), cells: array(object(row.table_row).cells).map(richText) }));
          out.push(rows.length ? { ...own, type: "table", hasColumnHeader: data.has_column_header === true, hasRowHeader: data.has_row_header === true, rows } : unsupported(block)); break;
        }
        case "column_list": {
          const columns = (block.children || []).filter(column => column.type === "column").map(column => ({ ...base(column), type: "column" as const, children: convert(column.children || []) }));
          out.push(columns.length ? { ...own, type: "columns", columns } : unsupported(block)); break;
        }
        case "column": out.push({ ...own, type: "column", children: children() }); break;
        case "synced_block": out.push(block.children?.length ? { ...own, type: "group", children: children() } : unsupported(block)); break;
        case "bookmark": case "embed": case "link_preview": {
          const href = httpUrl(text(data.url)); out.push(href ? { ...own, type: "linkCard", href, title: null, description: null, caption: richText(data.caption) } : unsupported(block)); break;
        }
        case "child_page": case "child_database": out.push({ ...own, type: "reference", kind: block.type === "child_page" ? "page" : "collection", title: text(data.title), href: null }); break;
        case "table_of_contents": out.push({ ...own, type: "tocHint", label: "See the article outline on the left." }); break;
        case "equation": out.push({ ...own, type: "equation", expression: text(data.expression) }); break;
        case "divider": out.push({ ...own, type: "divider" }); break;
        default: out.push(unsupported(block));
      }
    }
    return out;
  }
  try { return parseDocument({ schemaVersion: "1", truncated: false, nodes: convert(blocks) }); }
  catch { throw new Error("Published document does not satisfy the document contract."); }
}
