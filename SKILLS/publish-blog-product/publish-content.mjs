#!/usr/bin/env node
import path from "node:path";
import { atomicJson, friendlyFailure } from "../../tools/notion/lib.mjs";
import {
  assertFile,
  contentProperties,
  findExistingContentPage,
  getNotionClient,
  markdownToNotionBlocks,
  notionDataSourceParent,
  parseArgs,
  readJson,
  readText,
  requireEnv,
  resolveContentDir,
  uploadContentImageToOss,
  validateContentManifest,
} from "../_shared/content-tools.mjs";

import { updateContentPage } from "../_shared/publication.mjs";

const args = parseArgs();
const dryRun = Boolean(args["dry-run"]);
const overwrite = Boolean(args.overwrite);
const replaceContent = Boolean(args["replace-content"]);
if (overwrite && replaceContent) throw new Error("Choose --overwrite (metadata only) OR --replace-content");
const snapshotDir = path.resolve(args["snapshot-dir"] || ".local/publication-snapshots");
const notionDelayMs = Number(args["notion-delay-ms"] || process.env.NOTION_REQUEST_DELAY_MS || 450);
if (!Number.isFinite(notionDelayMs) || notionDelayMs < 0 || notionDelayMs > 10000) throw new Error("Invalid Notion request delay");
const dir = resolveContentDir(args);
const manifestPath = path.join(dir, "manifest.json");
const manifest = await readJson(manifestPath);
validateContentManifest(manifest);


const zhPath = path.join(dir, "draft.zh.md");
const enPath = path.join(dir, "draft.en.md");
const drafts = {
  zh: await readText(zhPath),
  en: await readText(enPath),
};

console.log(`Content workspace: ${dir}`);
console.log(`Type: ${manifest.type}`);
console.log(`Slug: ${manifest.slug}`);
console.log(`Mode: ${dryRun ? "dry-run" : "publish"}`);
if (replaceContent) console.log("Existing page content will be replaced.");
if (!dryRun) console.log(`Notion request delay: ${notionDelayMs}ms`);

if (dryRun) {
  if (manifest.cover && !/^https?:\/\//.test(manifest.cover)) assertFile(path.resolve(dir, manifest.cover), "Cover");
  for (const locale of ["zh", "en"]) {
    if (overwrite) { console.log(`${locale}: properties only; body and images unchanged`); continue; }
    const blocks = await markdownToNotionBlocks({
      markdown: drafts[locale],
      baseDir: dir,
      notion: null,
      slug: manifest.slug,
      dryRun: true,
    });
    console.log(`${locale}: ${blocks.length} Notion blocks`);
  }
  if (manifest.cover) console.log(`Cover candidate: ${path.resolve(dir, manifest.cover)}`);
  console.log("Dry-run completed. No Notion pages were created.");
  process.exit(0);
}

const notion = getNotionClient();
const databaseId = requireEnv("NOTION_CONTENT_DATABASE_ID");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function notionRequest(label, request, attempt = 1) {
  try {
    const result = await request();
    if (notionDelayMs > 0) await sleep(notionDelayMs);
    return result;
  } catch (error) {
    if (error?.code === "rate_limited" && attempt <= 6) {
      const waitMs = Math.min(15000, 1500 * attempt * attempt);
      console.warn(`${label}: Notion rate limited, retrying in ${waitMs}ms`);
      await sleep(waitMs);
      return notionRequest(label, request, attempt + 1);
    }
    throw error;
  }
}

const existingByLocale = new Map();
for (const locale of ["zh", "en"]) {
  const existing = await findExistingContentPage(notion, databaseId, manifest, locale);
  if (existing && !overwrite && !replaceContent) {
    throw new Error(
      `Content page already exists for ${manifest.slug}/${locale}. Use --overwrite to update properties or --replace-content to replace page blocks.`
    );
  }

  if (overwrite && !existing) throw new Error("Metadata-only update requires an existing page");
  existingByLocale.set(locale, existing);
}

// Metadata edits preserve existing covers and never upload article images.
const coverOssUrl = manifest.cover && !overwrite
  ? /^https?:\/\//.test(manifest.cover) ? manifest.cover : await uploadContentImageToOss({ slug: manifest.slug, absolutePath: path.resolve(dir, manifest.cover) })
  : null;

const created = [];
const receipt = { schemaVersion: 1, slug: manifest.slug, type: manifest.type, startedAt: new Date().toISOString(), status: "running", languages: {} };
const receiptFile = path.resolve(".local/publication-jobs", manifest.slug + "-" + Date.now() + ".json");
const saveReceipt = () => atomicJson(receiptFile, receipt);
await saveReceipt();
let activeLocale;
try {
for (const locale of ["zh", "en"]) {
  activeLocale = locale;
  const existing = existingByLocale.get(locale);
  const blocks = overwrite ? [] : await markdownToNotionBlocks({
    markdown: drafts[locale], baseDir: dir, notion, slug: manifest.slug, dryRun: false,
  });
  const properties = contentProperties(manifest, locale, coverOssUrl);
  let page;
  if (existing) {
    page = await updateContentPage({ notion, pageId: existing.id, properties, blocks,
      mode: overwrite ? "metadata" : "replace", snapshotDir, request: notionRequest });
  } else {
    // New pages stay private until the complete body has been read back.
    page = await notionRequest(locale + ": create draft", () => notion.pages.create({
      parent: notionDataSourceParent(databaseId),
      properties: { ...properties, Published: { checkbox: false } },
    }));
    await updateContentPage({ notion, pageId: page.id, properties, blocks, mode: "replace", snapshotDir, request: notionRequest });
  }

  created.push({ locale, id: page.id, url: page.url });
  receipt.languages[locale] = { status: "complete", pageId: page.id, published: Boolean(manifest.published) };
  await saveReceipt();
}
receipt.status = "complete";
await saveReceipt();
} catch (error) {
  receipt.status = "incomplete";
  receipt.languages[activeLocale] = { status: "failed", message: friendlyFailure(error) };
  await saveReceipt();
  console.error("Publication incomplete; inspect each language and snapshots. Receipt: " + receiptFile);
  throw error;
}

console.log("Publication receipt: " + receiptFile);
console.log("Processed Notion pages:");
console.table(created);
console.log(
  manifest.published
    ? "Pages are Published=true from manifest. Trigger revalidate to refresh the site."
    : "Pages are Published=false. Review in Notion, then trigger revalidate."
);
