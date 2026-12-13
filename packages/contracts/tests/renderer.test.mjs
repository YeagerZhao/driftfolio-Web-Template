import assert from "node:assert/strict";
import test from "node:test";
import { readFile, writeFile, unlink } from "node:fs/promises";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { allNodeDocument } from "./fixtures.mjs";

test("AST renderer keeps the reading HTML, legacy fragments and previously omitted children", async () => {
  const sourceUrl = new URL("../../../src/ui/views/article/NotionBlocks.tsx", import.meta.url);
  const source = (await readFile(sourceUrl, "utf8"))
    .replace('import Image from "next/image";', 'import { createElement } from "react"; const Image = (props) => { const attributes = { ...props }; delete attributes.unoptimized; return createElement("img", attributes); };')
    .replace('from "@notion-site/contracts"', 'from "../dist/index.js"');
  const compiled = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText;
  const output = new URL(`.renderer-${process.pid}-${Date.now()}.mjs`, import.meta.url);
  await writeFile(output, compiled);
  try {
    const { NotionBlocks } = await import(output.href);
    const html = renderToStaticMarkup(createElement(NotionBlocks, { blocks: allNodeDocument().nodes }));
    assert.match(html, /<div class="notion-blocks">/);
    assert.match(html, /<h2 id="heading" tabindex="-1"><span id="1234567890abcdef"/);
    assert.match(html, /<p>parent<\/p><p>child<\/p>/);
    assert.match(html, /class="notion-todo is-checked"/);
    assert.match(html, /<span>task<\/span><\/p><p>text<\/p>/);
    assert.match(html, /<blockquote>Own quote<p>text<\/p><\/blockquote>/);
    assert.match(html, /<ol><li>item<\/li><\/ol>/);
    assert.match(html, /<div class="notion-table-wrap"><table class="notion-table"><tbody>/);
    assert.match(html, /scope="col"/);
    assert.match(html, /class="notion-columns"/);
    assert.match(html, /<pre data-language="typescript"><code class="language-typescript">/);
    assert.ok(!html.includes("<script>"));
    assert.ok(!html.includes("rich_text"));
    assert.ok(!html.includes("/api/notion-image?"));
  } finally { await unlink(output); }
});
