import type { Doc, DocNode, Inline, TocEntry } from "./types.js";
import { ContractValidationError } from "./schema-runtime.js";

export function inlineText(content: Inline[]): string {
  return content.map((inline) => inline.type === "text" ? inline.text : inline.type === "inlineEquation" ? inline.expression : inlineText(inline.children)).join("");
}

export function nodeChildren(node: DocNode): DocNode[] {
  if ("children" in node) return node.children;
  if (node.type === "columns") return node.columns;
  if (node.type === "list" || node.type === "taskList") return node.items.flatMap((item) => item.children);
  return [];
}

export function documentToc(nodes: DocNode[]): TocEntry[] {
  const entries: TocEntry[] = [];
  for (const node of nodes) {
    if (node.type === "heading") {
      const title = inlineText(node.content).trim();
      if (title) entries.push({ id: node.id, title, level: node.level });
    }
    entries.push(...documentToc(nodeChildren(node)));
  }
  return entries;
}

/** Called after structural schema validation, before accepting or caching a document. */
export function assertDocumentIntegrity(document: Doc, toc?: TocEntry[]): void {
  const ids = new Set<string>();
  let count = 0;
  const fail = (message: string): never => { throw new ContractValidationError([{ path: "$.document", message }]); };
  const register = (id: string) => { if (ids.has(id)) fail(`duplicate node or legacy anchor: ${id}`); ids.add(id); };
  const visit = (nodes: DocNode[], depth: number) => {
    if (depth > 32) fail("document exceeds 32 nesting levels");
    for (const node of nodes) {
      if (++count > 20000) fail("document exceeds 20000 nodes");
      register(node.id);
      node.legacyAnchors?.forEach(register);
      if (node.type === "list" || node.type === "taskList") node.items.forEach((item) => register(item.id));
      if (node.type === "table") {
        const width = node.rows[0]?.cells.length;
        for (const row of node.rows) { register(row.id); if (row.cells.length !== width) fail("table rows have inconsistent column counts"); }
      }
      if (node.type === "image" && node.image.kind !== "image") fail("image node requires image media");
      if (node.type === "audio" && node.audio.kind !== "audio") fail("audio node requires audio media");
      if (node.type === "file" && node.file.kind !== "file" && node.file.kind !== "pdf") fail("file node requires file or PDF media");
      if (node.type === "video" && node.video.provider === "file" && node.video.media.kind !== "video") fail("hosted video requires video media");
      visit(nodeChildren(node), depth + 1);
    }
  };
  visit(document.nodes, 0);
  if (toc) {
    const expected = documentToc(document.nodes);
    if (toc.length !== expected.length || toc.some((entry, index) => entry.id !== expected[index]?.id || entry.title !== expected[index]?.title || entry.level !== expected[index]?.level)) fail("toc must match every nonempty heading in document order");
  }
}
