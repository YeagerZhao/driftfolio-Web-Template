import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

// Resolve at runtime so standalone output never embeds the build machine path.
// npm scripts and the generated standalone server run from the project root.
const directory = path.join(process.cwd(), "examples", "demo");
const plain = (text) => [{ type: "text", text: { content: text }, plain_text: text }];

/** A deliberately small Markdown reader for editable demonstration files.
 * The production Markdown publishing CLI uses its own full converter. */
export function parseDemoMarkdown(markdown, namespace = "example") {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  const id = (line, type) => createHash("sha256").update(namespace + ":" + line + ":" + type).digest("hex").slice(0, 32);
  const block = (line, type, data, children) => ({ object: "block", id: id(line, type), type, [type]: data, ...(children ? { has_children: true, children } : {}) });
  const rich = (text) => {
    const parts = [];
    const token = /\[([^\]]+)\]\(([^\s)]+)\)|\x60([^\x60]+)\x60|\*\*([^*]+)\*\*/g;
    let cursor = 0;
    for (const match of text.matchAll(token)) {
      if (match.index > cursor) parts.push(...plain(text.slice(cursor, match.index)));
      if (match[1]) parts.push({ type: "text", text: { content: match[1], link: { url: match[2] } }, plain_text: match[1], href: match[2] });
      else parts.push({ ...plain(match[3] || match[4])[0], annotations: match[3] ? { code: true } : { bold: true } });
      cursor = match.index + match[0].length;
    }
    if (cursor < text.length) parts.push(...plain(text.slice(cursor)));
    return parts.length ? parts : plain("");
  };
  const cells = (line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => rich(cell.trim()));
  const isBoundary = (line) => !line.trim() || /^(#{1,3}\s|\x60{3}|[-*]\s|\d+\.\s|>\s|!\[|\|)/.test(line);
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index].trim();
    if (!line) continue;
    const fence = line.match(/^\x60{3}(.*)$/);
    if (fence) {
      const start = index, code = [];
      while (++index < lines.length && !/^\x60{3}\s*$/.test(lines[index])) code.push(lines[index]);
      if (index >= lines.length) throw new Error("Unclosed demo code fence: " + namespace);
      blocks.push(block(start, "code", { language: ["", "text", "txt", "plain"].includes(fence[1].trim()) ? "plain text" : fence[1].trim(), rich_text: plain(code.join("\n")), caption: [] }));
      continue;
    }
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) { blocks.push(block(index, "heading_" + heading[1].length, { rich_text: rich(heading[2]) })); continue; }
    const image = line.match(/^!\[([^\]]*)\]\(([^\s)]+)\)$/);
    if (image) { blocks.push(block(index, "image", { type: "external", external: { url: image[2] }, caption: rich(image[1]) })); continue; }
    if (/^\|/.test(line) && index + 1 < lines.length && /^\|?\s*:?-{3}/.test(lines[index + 1].trim())) {
      const start = index, rows = [cells(line)]; index++;
      while (index + 1 < lines.length && /^\|/.test(lines[index + 1].trim())) rows.push(cells(lines[++index]));
      if (rows.some((row) => row.length !== rows[0].length)) throw new Error("Inconsistent demo table width: " + namespace);
      blocks.push(block(start, "table", { table_width: rows[0].length, has_column_header: true, has_row_header: false }, rows.map((row, offset) => block(start + offset, "table_row", { cells: row }))));
      continue;
    }
    const bullet = line.match(/^[-*]\s+(.+)$/);
    if (bullet) { blocks.push(block(index, "bulleted_list_item", { rich_text: rich(bullet[1]) })); continue; }
    const numbered = line.match(/^\d+\.\s+(.+)$/);
    if (numbered) { blocks.push(block(index, "numbered_list_item", { rich_text: rich(numbered[1]) })); continue; }
    const quote = line.match(/^>\s?(.*)$/);
    if (quote) { blocks.push(block(index, "quote", { rich_text: rich(quote[1]) })); continue; }
    const start = index, paragraph = [line];
    while (index + 1 < lines.length && !isBoundary(lines[index + 1].trim())) paragraph.push(lines[++index].trim());
    blocks.push(block(start, "paragraph", { rich_text: rich(paragraph.join(" ")) }));
  }
  return blocks;
}

export function loadDemoContent() {
  const records = JSON.parse(fs.readFileSync(path.join(directory, "content.json"), "utf8"));
  if (!Array.isArray(records)) throw new Error("Demo content manifest must be an array.");
  const seen = new Set();
  return records.map((record) => {
    if (!["blog", "product"].includes(record.type) || !["zh", "en"].includes(record.language) || !/^[a-z0-9-]+$/.test(record.slug) || !/^articles\/[a-z0-9-]+\.(?:zh|en)\.md$/.test(record.body)) throw new Error("Invalid demo content record.");
    const key = [record.type, record.language, record.slug].join(":");
    if (seen.has(key)) throw new Error("Duplicate demo content identity: " + key);
    seen.add(key);
    return { ...record, blocks: parseDemoMarkdown(fs.readFileSync(path.join(directory, record.body), "utf8"), key) };
  });
}

export function loadDemoGallery() {
  return JSON.parse(fs.readFileSync(path.join(directory, "gallery.json"), "utf8"));
}

export function loadDemoAbout() {
  return JSON.parse(fs.readFileSync(path.join(directory, "about.json"), "utf8"));
}
