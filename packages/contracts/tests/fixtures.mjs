const text = (value) => [{ type: "text", text: value }];
const paragraph = (id, value = "text", children = []) => ({ id, type: "paragraph", content: text(value), children });
const image = { id: "asset_image", kind: "image", url: "https://media.example.com/picture.webp", alt: "A mountain", width: 1200, height: 760, mimeType: "image/webp" };
const media = (kind) => ({ ...image, id: `asset_${kind}`, kind, mimeType: null });
const document = (nodes) => ({ schemaVersion: "1", nodes, truncated: false });

export function allNodeDocument() {
  return document([
    paragraph("paragraph", "parent", [paragraph("paragraph_child", "child")]),
    { id: "heading", type: "heading", level: 2, content: text("Chapter"), children: [], legacyAnchors: ["1234567890abcdef"] },
    { id: "list", type: "list", ordered: true, items: [{ id: "list_item", content: text("item"), children: [] }] },
    { id: "tasks", type: "taskList", items: [{ id: "task_item", checked: true, content: text("task"), children: [paragraph("task_child")] }] },
    { id: "quote", type: "quote", content: text("Own quote"), children: [paragraph("quote_child")] },
    { id: "callout", type: "callout", tone: "info", icon: "💡", content: text("tip"), children: [] },
    { id: "details", type: "details", summary: text("Read more"), children: [paragraph("details_child")] },
    { id: "code", type: "code", language: "typescript", code: "const a = '<script>';", caption: [] },
    { id: "image", type: "image", image, caption: text("Caption") },
    { id: "table", type: "table", hasColumnHeader: true, hasRowHeader: true, rows: [{ id: "row_one", cells: [text("A"), text("B")] }, { id: "row_two", cells: [text("C"), text("D")] }] },
    { id: "columns", type: "columns", columns: [{ id: "column_nested", type: "column", children: [paragraph("column_child")] }] },
    { id: "column", type: "column", children: [] },
    { id: "group", type: "group", children: [paragraph("synced_child")] },
    { id: "link", type: "linkCard", href: "https://example.com/", title: null, description: null, caption: [] },
    { id: "file", type: "file", file: media("pdf"), title: "PDF", caption: [] },
    { id: "video", type: "video", video: { provider: "file", media: media("video") }, caption: [] },
    { id: "audio", type: "audio", audio: media("audio"), caption: [] },
    { id: "equation", type: "equation", expression: "E=mc^2" },
    { id: "divider", type: "divider" },
    { id: "reference", type: "reference", kind: "page", title: "Page", href: null },
    { id: "toc", type: "tocHint", label: "See the article outline on the left." },
    { id: "unknown", type: "unsupported", message: "This content is not available in this view." },
  ]);
}

export { text, paragraph, document, media, image };
