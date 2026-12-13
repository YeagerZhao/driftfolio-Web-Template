import assert from "node:assert/strict";
import test from "node:test";
import { parseContract, parseDocument, documentToc, assertDocumentIntegrity, ContractValidationError } from "../dist/index.js";

import { allNodeDocument, text, paragraph, document, media, image } from './fixtures.mjs';

test("the independent AST accepts all 22 node kinds and preserves nested content and legacy fragments", () => {
  const doc = parseDocument(allNodeDocument());
  assert.equal(new Set(doc.nodes.map((node) => node.type)).size, 22);
  assert.equal(doc.nodes[0].children[0].content[0].text, "child");
  assert.deepEqual(doc.nodes[1].legacyAnchors, ["1234567890abcdef"]);
  assert.deepEqual(documentToc(doc.nodes), [{ id: "heading", title: "Chapter", level: 2 }]);
});

test("schema rejects raw CMS fields, unknown node discriminators, unsafe links and truncated documents", () => {
  const badField = allNodeDocument(); badField.nodes[0].rich_text = [];
  const unsafeLink = document([paragraph("para")]); unsafeLink.nodes[0].content = [{ type: "link", href: "javascript:alert(1)", children: text("click") }];
  const inheritedName = JSON.parse('{"schemaVersion":"1","nodes":[],"truncated":false,"constructor":{}}');
  for (const value of [badField, document([{ id: "bad", type: "raw_notion_block" }]), document([{ id: "bad", type: "constructor" }]), inheritedName, unsafeLink, { ...allNodeDocument(), truncated: true }]) assert.throws(() => parseDocument(value), ContractValidationError);
});

test("aliases, list items, rows and node ids share one collision-free namespace", () => {
  const duplicateAlias = allNodeDocument(); duplicateAlias.nodes[1].legacyAnchors = ["paragraph_child"];
  const duplicateItem = allNodeDocument(); duplicateItem.nodes[2].items[0].id = "heading";
  const duplicateRow = allNodeDocument(); duplicateRow.nodes[9].rows[1].id = "row_one";
  for (const value of [duplicateAlias, duplicateItem, duplicateRow]) assert.throws(() => parseDocument(value), /duplicate node or legacy anchor/);
});

test("semantic integrity rejects mismatched table widths, media kinds and signed origin URLs", () => {
  const unevenTable = allNodeDocument(); unevenTable.nodes[9].rows[1].cells.pop();
  const wrongMedia = allNodeDocument(); wrongMedia.nodes[8].image = media("audio");
  const signed = allNodeDocument(); signed.nodes[8].image = { ...image, url: "https://source.example.com/image?X-Amz-Signature=private" };
  assert.throws(() => parseDocument(unevenTable), /inconsistent column counts/);
  assert.throws(() => parseDocument(wrongMedia), /requires image media/);
  assert.throws(() => parseDocument(signed), /signed origin/);
});

test("TOC is checked against actual nested headings in document order", () => {
  const doc = allNodeDocument();
  doc.nodes[0].children.push({ id: "deep_heading", type: "heading", level: 3, content: text("Nested"), children: [] });
  assert.deepEqual(documentToc(doc.nodes).map((entry) => entry.id), ["deep_heading", "heading"]);
  assert.throws(() => assertDocumentIntegrity(doc, [{ id: "heading", title: "Chapter", level: 2 }]), /toc must match/);
  assert.doesNotThrow(() => assertDocumentIntegrity(doc, documentToc(doc.nodes)));
  assert.doesNotThrow(() => assertDocumentIntegrity(doc, documentToc(doc.nodes).map(({ id, title, level }) => ({ level, title, id }))));
});

test("deep input fails explicitly and cannot be mistaken for a successful partial document", () => {
  let child = paragraph("leaf");
  for (let index = 0; index < 40; index++) child = paragraph(`level_${index}`, "nested", [child]);
  assert.throws(() => parseDocument(document([child])), /depth budget|nesting levels/);
});

test("runtime contract validates pagination coupling, dates and event resource shapes", () => {
  assert.throws(() => parseContract("Page", { hasMore: true, nextCursor: null, total: 5 }), /nextCursor/);
  assert.throws(() => parseContract("Date", "2025-02-29"), /date/);
  assert.equal(parseContract("Date", "2024-02-29"), "2024-02-29");
  assert.throws(() => parseContract("ContentChangeEvent", { eventId: "12345678-1234-1234-1234-123456789abc", occurredAt: "2026-11-09T00:00:00Z", action: "update", scope: "content", resources: [{ type: "blog", locale: "zh", slug: "hello", path: "/admin" }] }), /unexpected field/);
});
