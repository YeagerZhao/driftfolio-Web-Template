import { pathToFileURL } from "node:url";
import path from "node:path";
import { loadDemoAbout, loadDemoContent, loadDemoGallery } from "../../examples/demo/load.mjs";
import { collectPages, friendlyFailure, getClient, loadEnvironment, normalizeNotionId, parseOptions, readSources, validateSources } from "./lib.mjs";
import { applySetup } from "./setup.mjs";
import { seedExamples } from "./seed.mjs";
import { buildTemplateGuide, viewPresets } from "./template-content.mjs";

const repoUrl = "https://github.com/YeagerZhao/driftfolio-Web-Template";
const media = "https://raw.githubusercontent.com/YeagerZhao/driftfolio-Web-Template/main/docs/media/";
const illustration = file => media + path.basename(file, ".svg") + ".png";

export function templateExamples() {
  const content = loadDemoContent().map(item => item.coverImage ? { ...item, coverImage: illustration(item.coverImage) } : item);
  const gallery = loadDemoGallery();
  for (const row of gallery.journeys) row.coverImageUrl = illustration(row.coverImageUrl);
  for (const photo of gallery.photos) photo.imageUrl = illustration(photo.imageUrl);
  return { content, gallery, about: loadDemoAbout() };
}

// Never change an existing parent or a database selected via the manual ID variables.
export async function createTemplate(notion, parentId) {
  const children = await collectPages(cursor => notion.blocks.children.list({ block_id: parentId, start_cursor: cursor, page_size: 100 }));
  if (children.some(block => block.type !== "paragraph" || block.has_children || block.paragraph.rich_text.length)) {
    throw new Error("Choose a new blank page. Existing content and previous copies are never overwritten.");
  }
  const page = await notion.pages.create({
    parent: { type: "page_id", page_id: parentId },
    properties: { title: { title: [{ type: "text", text: { content: "driftfolio-cms" } }] } },
    cover: { type: "external", external: { url: illustration("coast.svg") } },
    children: buildTemplateGuide({ repoUrl }),
  });
  console.log("Save this new CMS page link for Vercel:", page.url);
  const sources = await applySetup({ notion, parentId: page.id });
  const ids = Object.fromEntries(Object.entries(sources).map(([name, source]) => [name, source.dataSourceId]));
  const schemas = await readSources(notion, ids);
  const issues = validateSources(schemas, ids);
  if (issues.length) throw new Error(issues.join("\n"));
  const receipt = await seedExamples({ notion, ids, ...templateExamples(), site: repoUrl, published: true, withCovers: true });
  for (const [name, { databaseId, dataSourceId }] of Object.entries(sources)) {
    for (const view of viewPresets(name, schemas[name].properties)) {
      await notion.views.create({ database_id: databaseId, data_source_id: dataSourceId, ...view });
    }
  }
  console.log("Created four databases and 11 view presets. Example rows:", receipt.records.length);
  console.log("Grant a read-only connection access to the new CMS page. Use its link in Vercel:", page.url);
}

async function main() {
  const args = parseOptions(process.argv.slice(2), { apply: true });
  if (!args.apply) {
    console.log("Offline plan: create one CMS child under a blank page, four databases, 11 view presets and 33 published example records. No Notion sharing settings are changed. Use --apply to create.");
    return;
  }
  loadEnvironment();
  const parentId = normalizeNotionId(process.env.NOTION_CMS_PARENT_PAGE_ID);
  await createTemplate(await getClient(), parentId);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(error => { console.error(friendlyFailure(error)); process.exitCode = 1; });
}
