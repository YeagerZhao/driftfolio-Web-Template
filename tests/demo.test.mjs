import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { createHash } from "node:crypto";
import ts from "typescript";
import { parseContract, parseDocument, documentToc } from "@notion-site/contracts";
import { loadDemoContent, loadDemoGallery, loadDemoAbout, parseDemoMarkdown } from "../examples/demo/load.mjs";

// Import the actual pure normalization module without its unrelated server-only
// media registry. The only substituted helper is the deterministic hash function.
const compiledModules = new Map();
async function moduleUrl(relative) {
  if (compiledModules.has(relative)) return compiledModules.get(relative);
  const filename = new URL(relative, import.meta.url);
  let code = ts.transpileModule(await fs.readFile(filename, "utf8"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
  const contract = new URL("../packages/contracts/dist/index.js", import.meta.url).href;
  const hashing = "data:text/javascript;base64," + Buffer.from('import {createHash} from "node:crypto";export const hash=value=>createHash("sha256").update(JSON.stringify(value)||"null").digest("hex");').toString("base64");
  code = code.replaceAll('"@notion-site/contracts"', JSON.stringify(contract)).replaceAll('"../images/resources"', JSON.stringify(hashing));
  const noop = "data:text/javascript;base64," + Buffer.from("export {};").toString("base64");
  code = code.replaceAll('"server-only"', JSON.stringify(noop)).replaceAll('"react"', JSON.stringify(new URL("../node_modules/react/index.js", import.meta.url).href)).replaceAll('"../../../examples/demo/load.mjs"', JSON.stringify(new URL("../examples/demo/load.mjs", import.meta.url).href));
  for (const specifier of ["./normalize", "../content/normalize"]) if (code.includes(JSON.stringify(specifier))) code = code.replaceAll(JSON.stringify(specifier), JSON.stringify(await moduleUrl("../src/server/content/normalize.ts")));
  if (code.includes('"../content/models"')) code = code.replaceAll('"../content/models"', JSON.stringify(await moduleUrl("../src/server/content/models.ts")));
  const url = "data:text/javascript;base64," + Buffer.from(code).toString("base64");
  compiledModules.set(relative, url);
  return url;
}

async function loadPureModule(relative) { return import(await moduleUrl(relative)); }

const localMedia = (input) => parseContract("MediaRef", { id: "asset_" + createHash("sha256").update(input.url).digest("hex").slice(0, 24), kind: "image", url: input.url, alt: input.alt || "Demo image", width: input.width || null, height: input.height || null, mimeType: "image/svg+xml" });

test("five editable guides and the example project have complete bilingual identities", () => {
  const records = loadDemoContent();
  assert.equal(records.length, 12);
  for (const language of ["zh", "en"]) {
    assert.equal(records.filter((record) => record.type === "blog" && record.language === language).length, 5);
    assert.equal(records.filter((record) => record.type === "product" && record.language === language).length, 1);
  }
  for (const record of records) assert.ok(records.some((other) => other.type === record.type && other.slug === record.slug && other.language !== record.language));
});

test("every editable Markdown example normalizes into a valid AST with a two-level outline", async () => {
  const { normalizeNotionDocument } = await loadPureModule("../src/server/content/normalize.ts");
  for (const record of loadDemoContent()) {
    const document = parseDocument(normalizeNotionDocument(record.blocks, { title: record.title, owner: { type: record.type, locale: record.language, slug: record.slug }, registerMedia: localMedia }));
    const toc = documentToc(document.nodes);
    assert.ok(toc.some((heading) => heading.level === 2), record.slug);
    assert.ok(toc.some((heading) => heading.level === 3), record.slug);
    assert.ok(!document.nodes.some((node) => node.type === "unsupported"), record.slug);
    assert.ok(!JSON.stringify(document).includes("rich_text"));
    assert.equal(new Set(toc.map((heading) => heading.id)).size, toc.length);
  }
});

test("geometric media have valid dimensions, local fixtures and bilingual album relations", async () => {
  const { journeys, photos } = loadDemoGallery();
  assert.equal(journeys.length, 6);
  assert.equal(photos.length, 9);
  for (const photo of photos) {
    assert.ok(photo.width > 0 && photo.height > 0);
    const svg = await fs.readFile(new URL("../public" + photo.imageUrl, import.meta.url), "utf8");
    assert.ok(svg.includes('width="' + photo.width + '"'));
    assert.ok(svg.includes('height="' + photo.height + '"'));
    assert.ok(photo.alt);
    assert.equal(photo.journeyIds.length, 2);
    for (const id of photo.journeyIds) assert.ok(journeys.some((journey) => journey.id === id));
  }
});

test("demo gallery uses the real cursor pagination and month-album navigation", async () => {
  const { aggregateGallery, galleryPage, normalizeGalleryQuery, locateGalleryMedia } = await loadPureModule("../src/server/content/gallery-core.ts");
  const { journeys, photos } = loadDemoGallery();
  for (const locale of ["zh", "en"]) {
    const snapshot = aggregateGallery(journeys, photos, localMedia, locale);
    assert.ok(snapshot.items.every((item) => item.image !== null), "all demo images must survive media contract validation");
    for (const item of snapshot.items) assert.match(item.image.url, /^\/demo\/study-\d{2}\.svg$/);
    let cursor = null;
    const ids = [];
    do {
      const page = galleryPage(snapshot, normalizeGalleryQuery({ locale, limit: 3, cursor }));
      assert.equal(page.facets.navigation.length, 3);
      assert.equal(page.page.total, 9);
      ids.push(...page.items.map((item) => item.mediaId));
      cursor = page.page.nextCursor;
    } while (cursor);
    assert.equal(ids.length, 9);
    assert.equal(new Set(ids).size, 9);
    const location = locateGalleryMedia(snapshot, ids[4], normalizeGalleryQuery({ locale, limit: 3 }));
    assert.equal(location.item.mediaId, ids[4]);
    assert.ok(location.previousMediaId && location.nextMediaId);
  }
});

test("demo About is fictional and Markdown syntax errors fail explicitly", () => {
  const about = loadDemoAbout();
  for (const locale of ["zh", "en"]) {
    assert.ok(about[locale].profile.intro);
    assert.ok(about[locale].timeline.length);
    assert.ok(about[locale].highlights.length);
  }
  assert.throws(() => parseDemoMarkdown(String.fromCharCode(96).repeat(3) + "text\nunfinished"), /Unclosed/);
  assert.throws(() => parseDemoMarkdown("| A | B |\n| --- | --- |\n| one |"), /table width/);
});

test("typed demo bridge validates every detail and refuses unsafe media paths", async () => {
  const bridge = await loadPureModule("../src/server/demo/index.ts");
  for (const record of loadDemoContent()) {
    const detail = bridge.demoContentDetail(record.type, record.slug, record.language);
    assert.ok(detail);
    assert.equal(detail.data.title, record.title);
    assert.equal(detail.data.translations.length, 2);
    assert.ok(detail.data.toc.length);
  }
  const { photos } = loadDemoGallery();
  for (const photo of photos) {
    const media = bridge.demoRegisterMedia({ url: photo.imageUrl, kind: "image", alt: photo.alt, width: photo.width, height: photo.height, source: { kind: "page", id: photo.id }, owner: { type: "journey", locale: "zh", slug: "layout-studies-january" } });
    assert.equal(media.url, photo.imageUrl);
    assert.equal(media.width, photo.width);
    assert.equal(media.height, photo.height);
  }
  for (const url of ["//external.invalid/image.svg", "/demo/../private.svg", "/demo/%2e%2e/private.svg", "data:image/svg+xml,test", "http://external.invalid/image.svg"]) {
    assert.throws(() => parseContract("PublicMediaUrl", url), undefined, url);
    assert.throws(() => bridge.demoRegisterMedia({ url }), undefined, url);
  }
  const { createMediaAsset } = await loadPureModule("../src/server/images/resources.ts");
  assert.throws(() => createMediaAsset({ url: "/demo/study-01.svg" }), /Invalid URL/);
});
