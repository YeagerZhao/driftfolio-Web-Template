import fs from "node:fs/promises";
import path from "node:path";
import { existsSync } from "node:fs";
import { Client } from "@notionhq/client";
import { createHash } from "node:crypto";
import { normalizeBlogTags } from "../../src/shared/blog-categories.mjs";

import { loadEnvironment } from "../../tools/notion/lib.mjs";
import { NOTION_API_VERSION } from "../../tools/notion/schema.mjs";
loadEnvironment();

export const DEFAULT_WORKSPACE_DIR =
  process.env.CONTENT_WORKSPACE_DIR ||
  path.resolve("content");
export const DEFAULT_ARCHIVE_DIR =
  process.env.CONTENT_ARCHIVE_DIR || path.resolve(".local/archive");

export function parseArgs(argv = process.argv.slice(2)) {
  const args = { _: [] };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) {
      args._.push(token);
      continue;
    }
    const key = token.slice(2);
    const next = argv[index + 1];
    if (!next || next.startsWith("--")) {
      args[key] = true;
    } else {
      args[key] = next;
      index += 1;
    }
  }
  return args;
}

export function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

export function getNotionClient() {
  return new Client({ auth: requireEnv("NOTION_API_KEY"), notionVersion: NOTION_API_VERSION });
}

export async function queryNotionDataSource(notion, args) {
  const results = [];
  const seen = new Set();
  let cursor;
  do {
    const { database_id, ...rest } = args;
    const response = notion.dataSources?.query
      ? await notion.dataSources.query({ ...rest, data_source_id: database_id, page_size: 100, start_cursor: cursor })
      : await notion.databases.query({ ...args, page_size: 100, start_cursor: cursor });
    results.push(...response.results);
    if (!response.has_more) break;
    if (!response.next_cursor || seen.has(response.next_cursor)) throw new Error("Invalid data source pagination cursor");
    seen.add(response.next_cursor);
    cursor = response.next_cursor;
  } while (cursor);
  return { results };
}

export function notionDataSourceParent(databaseId) {
  return { data_source_id: databaseId };
}

export async function readJson(filePath) {
  return JSON.parse((await fs.readFile(filePath, "utf8")).replace(/^\uFEFF/, ""));
}

export async function readText(filePath) {
  return fs.readFile(filePath, "utf8");
}

export function resolveContentDir(args) {
  const dir = args.dir || args._[0];
  if (!dir) {
    throw new Error(
      `Missing --dir. Example: --dir "${path.join(DEFAULT_WORKSPACE_DIR, "content", "blog", "my-post")}"`
    );
  }
  return path.resolve(dir);
}

export function assertFile(filePath, label = filePath) {
  if (!existsSync(filePath)) throw new Error(`${label} does not exist: ${filePath}`);
}

export function validateContentManifest(manifest) {
  const required = ["type", "slug", "date", "zh", "en"];
  if (!/^[a-z0-9][a-z0-9_-]{0,199}$/.test(manifest.slug || "")) throw new Error("manifest.slug must be a stable lowercase URL segment");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(manifest.date || "") || !Number.isFinite(Date.parse(manifest.date))) throw new Error("manifest.date must be YYYY-MM-DD");
  if (manifest.published !== undefined && typeof manifest.published !== "boolean") throw new Error("manifest.published must be boolean");
  if (manifest.status && !["completed","active","planned"].includes(manifest.status)) throw new Error("Invalid product status");
  for (const key of required) {
    if (!manifest[key]) throw new Error(`manifest.json missing ${key}`);
  }
  if (!["blog", "product"].includes(manifest.type)) {
    throw new Error("manifest.type must be blog or product");
  }
  if (manifest.type === "blog") manifest.tags = normalizeBlogTags(manifest.tags);
  for (const locale of ["zh", "en"]) {
    for (const key of ["title", "summary"]) {
      if (!manifest[locale]?.[key]) throw new Error(`manifest.${locale}.${key} is required`);
    }
  }
}

export function richText(content) {
  if (!content) return [];
  const chunks = [];
  for (let index = 0; index < content.length; index += 1900) {
    chunks.push({
      type: "text",
      text: { content: content.slice(index, index + 1900) },
    });
  }
  return chunks;
}

export function propertyText(content) {
  return { rich_text: richText(content || "") };
}

export function titleText(content) {
  return { title: richText(content || "") };
}

export function detectContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const map = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".gif": "image/gif",
    ".webp": "image/webp",
  };
  return map[ext] || "application/octet-stream";
}

export async function uploadNotionFile(notion, filePath) {
  const filename = path.basename(filePath);
  const contentType = detectContentType(filePath);
  const upload = await notion.fileUploads.create({
    mode: "single_part",
    filename,
    content_type: contentType,
  });
  const bytes = await fs.readFile(filePath);
  await notion.fileUploads.send({
    file_upload_id: upload.id,
    file: {
      filename,
      data: new Blob([bytes], { type: contentType }),
    },
  });
  return { id: upload.id };
}

// Optional local-media upload. Remote images and text-only publication need no OSS credentials.
let _ossClient = null;
let _ossBaseUrl = null;

function readOssEnv(name, fallback) {
  return process.env[name] || (fallback ? process.env[fallback] : undefined);
}

export async function getOssClient() {
  if (_ossClient) return _ossClient;
  const accessKeyId = readOssEnv("ALI_OSS_ACCESS_KEY_ID", "ALIYUN_ACCESS_KEY_ID");
  const accessKeySecret = readOssEnv("ALI_OSS_ACCESS_KEY_SECRET", "ALIYUN_ACCESS_KEY_SECRET");
  if (!accessKeyId || !accessKeySecret) {
    throw new Error("Missing env: ALI_OSS_ACCESS_KEY_ID / ALI_OSS_ACCESS_KEY_SECRET");
  }
  const { default: OSS } = await import("ali-oss");
  _ossClient = new OSS({
    region: requireEnv("ALI_OSS_REGION"),
    accessKeyId,
    accessKeySecret,
    bucket: requireEnv("ALI_OSS_BUCKET"),
    endpoint: process.env.ALI_OSS_ENDPOINT || undefined,
  });
  return _ossClient;
}

export function getOssBaseUrl() {
  if (_ossBaseUrl) return _ossBaseUrl;
  _ossBaseUrl = requireEnv("ALI_OSS_PUBLIC_BASE_URL").replace(/\/$/, "");
  return _ossBaseUrl;
}

/**
 * Upload a local content image (referenced by markdown ![](images/x.png) or
 * by manifest.cover) to OSS and return the public URL. Idempotent on key.
 *
 * Key shape: content/<slug>/<stem>-<content-hash><extension>
 *   - <slug> from manifest.slug
 *   - <content-hash> = first 16 SHA-256 hex characters; preserves extension
 */
export async function uploadContentImageToOss({ slug, absolutePath }) {
  const client = await getOssClient();
  const baseUrl = getOssBaseUrl();
  const basename = path.basename(absolutePath);
  const bytes = await fs.readFile(absolutePath);
  const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
  const extension = path.extname(basename);
  const stem = path.basename(basename, extension);
  const prefix = (process.env.OSS_CONTENT_PREFIX || "content").replace(/^\/+|\/+$/g, "");
  if (!/^[a-zA-Z0-9/_-]+$/.test(prefix) || prefix.split("/").includes("..")) throw new Error("Invalid OSS_CONTENT_PREFIX");
  const key = `${prefix}/${slug}/${stem}-${hash}${extension}`;
  await client.put(key, bytes, {
    mime: detectContentType(absolutePath),
    headers: { "Cache-Control": "public, max-age=31536000, immutable" },
  });
  return `${baseUrl}/${key}`;
}

// Notion's code.language is a strict enum. Map common fence aliases (and a few
// non-supported langs) to the nearest supported value so writers can use ```ts
// / ```text / ```nginx etc. without the publish call 400'ing. @tryfabric/martian
// canonicalizes most short aliases already, but it doesn't cover every case
// (e.g. "text", "nginx"), so we run our own normalize on top of its output.
const NOTION_LANG_ALIASES = {
  text: "plain text",
  txt: "plain text",
  js: "javascript",
  ts: "typescript",
  tsx: "typescript",
  jsx: "javascript",
  py: "python",
  rb: "ruby",
  sh: "shell",
  zsh: "shell",
  dockerfile: "docker",
  nginx: "plain text",
  env: "bash",
  conf: "plain text",
};

function normalizeNotionLanguage(lang) {
  if (!lang) return "plain text";
  const lower = lang.toLowerCase().trim();
  return NOTION_LANG_ALIASES[lower] ?? lower;
}

// Convert Markdown, normalize code fences and optionally upload local media.
const CHILD_CONTAINERS = [
  "bulleted_list_item",
  "numbered_list_item",
  "quote",
  "toggle",
  "callout",
  "synced_block",
];

function buildAltLookup(markdown) {
  const lookup = new Map();
  const re = /!\[([^\]]*)\]\(([^)]+)\)/g;
  let match;
  while ((match = re.exec(markdown)) !== null) {
    if (!lookup.has(match[2])) lookup.set(match[2], match[1]);
  }
  return lookup;
}

async function swapImageToOss(block, ctx) {
  if (block.image?.type !== "external") return;
  const url = block.image.external.url;
  const alt = ctx.altByUrl.get(url) || "";
  if (alt) block.image.caption = richText(alt);
  // Already an http(s) URL — leave as-is (might be a remote image the
  // author intentionally embedded, e.g. Unsplash).
  if (/^https?:\/\//i.test(url)) return;
  const absolute = path.resolve(ctx.baseDir, url);
  const relative = path.relative(path.resolve(ctx.baseDir), absolute);
  if (relative.startsWith("..") || path.isAbsolute(relative)) throw new Error("Markdown images must stay inside the content directory");
  assertFile(absolute, `Markdown image ${url}`);
  if (ctx.dryRun) {
    block.type = "paragraph";
    block.paragraph = { rich_text: richText(`[OSS upload: ${url}]`) };
    delete block.image;
    return;
  }
  const ossUrl = await uploadContentImageToOss({
    slug: ctx.slug,
    absolutePath: absolute,
  });
  block.image = {
    type: "external",
    external: { url: ossUrl },
    caption: richText(alt),
  };
}

async function postProcessBlocks(blocks, ctx) {
  for (const block of blocks) {
    if (block.type === "image") {
      await swapImageToOss(block, ctx);
    }
    if (block.type === "code") {
      block.code.language = normalizeNotionLanguage(block.code.language);
    }
    if (block.type === "table" && block.table?.children) {
      await postProcessBlocks(block.table.children, ctx);
    }
    for (const key of CHILD_CONTAINERS) {
      const children = block[key]?.children;
      if (children) await postProcessBlocks(children, ctx);
    }
  }
}

// Pre-rewrite fence info-strings BEFORE martian. Martian uses a "closest match"
// search to map unknown languages, and silently picks bad neighbours — e.g.
// `text` → `vb.net`. Doing the alias swap on the source string sidesteps that
// entirely.
function normalizeMarkdownFences(markdown) {
  return markdown.replace(/^```([^\s`]+)/gm, (full, lang) => {
    const canonical = NOTION_LANG_ALIASES[lang.toLowerCase().trim()];
    return canonical ? "```" + canonical : full;
  });
}

export async function markdownToNotionBlocks({
  markdown,
  baseDir,
  notion,
  slug,
  dryRun = false,
}) {
  if (!slug) {
    throw new Error("markdownToNotionBlocks: slug is required (used for OSS image keys)");
  }
  const { markdownToBlocks } = await import("@tryfabric/martian");
  const normalized = normalizeMarkdownFences(markdown);
  const blocks = markdownToBlocks(normalized, { strictImageUrls: false });
  const ctx = {
    baseDir,
    notion,
    slug,
    dryRun,
    altByUrl: buildAltLookup(markdown),
  };
  await postProcessBlocks(blocks, ctx);
  return blocks;
}

export function chunk(items, size = 100) {
  const chunks = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

export function contentProperties(manifest, locale, coverOssUrl) {
  const local = manifest[locale];
  const tags = manifest.type === "blog" ? normalizeBlogTags(manifest.tags) : (manifest.tags || []);
  const props = {
    Title: titleText(local.title),
    ContentType: { select: { name: manifest.type } },
    Language: { select: { name: locale } },
    Slug: propertyText(manifest.slug),
    Summary: propertyText(local.summary),
    Date: { date: { start: manifest.date } },
    Tags: { multi_select: tags.map((name) => ({ name })) },
    Published: { checkbox: Boolean(manifest.published) },
    Featured: { checkbox: Boolean(manifest.featured) },
  };

  if (manifest.type === "product") {
    props.ProductUrl = manifest.productUrl ? { url: manifest.productUrl } : undefined;
    if (manifest.status) props.Status = { select: { name: manifest.status } };
  }

  // Covers may be remote URLs or optionally uploaded local files.
  if (coverOssUrl) {
    props.CoverImage = {
      files: [
        {
          type: "external",
          name: path.basename(manifest.cover || "cover"),
          external: { url: coverOssUrl },
        },
      ],
    };
  }

  return Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined));
}

export async function findExistingContentPage(notion, databaseId, manifest, locale) {
  const response = await queryNotionDataSource(notion, {
    database_id: databaseId,
    filter: {
      and: [
        { property: "ContentType", select: { equals: manifest.type } },
        { property: "Slug", rich_text: { equals: manifest.slug } },
        { property: "Language", select: { equals: locale } },
      ],
    },
    page_size: 1,
  });
  if (response.results.length > 1) throw new Error(`Duplicate Content rows for ${manifest.type}/${manifest.slug}/${locale}`);
  return response.results[0] || null;
}
