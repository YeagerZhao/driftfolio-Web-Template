import test from "node:test";
import assert from "node:assert/strict";
import { buildTemplateGuide, viewPresets } from "../tools/notion/template-content.mjs";
import { schemaDefinitions } from "../tools/notion/schema.mjs";

const sourceProperties = name => Object.fromEntries(Object.entries(schemaDefinitions("new-journey-source")[name]).map(([key, value]) => [key, { id: key === "Title" || key === "Name" ? "title" : "property-" + key, type: Object.keys(value)[0], ...value }]));

test("template guide is self-contained, deployable and valid for one block append", () => {
  const blocks = buildTemplateGuide({ repoUrl: "https://github.com/example/driftfolio-Web-Template", templateVersion: "0.1.0" });
  assert.ok(blocks.length > 20 && blocks.length <= 100);
  for (const item of blocks) {
    assert.equal(item.object, "block");
    assert.equal(item.id, undefined);
    assert.equal(item.has_children, undefined);
    assert.ok(item[item.type]);
    for (const value of item[item.type].rich_text || []) {
      assert.equal(value.type, "text");
      assert.ok(value.text.content.length <= 2000);
      assert.equal(value.plain_text, undefined);
    }
  }
  const guide = JSON.stringify(blocks);
  for (const key of ["Content", "Journey", "JourneyPhoto", "About", "how-it-works", "connect-notion", "publish-content", "make-it-yours", "deploy-and-maintain", "data source ID", "NOTION_CMS_PARENT_PAGE_ID", "MIT", "https://vercel.com/new/clone?", "Published", "S/M/L"]) assert.ok(guide.includes(key), key);
  assert.match(guide, /不会把 Notion 页面本身变成公开页面/);
  assert.equal(blocks.at(-1).paragraph.rich_text[0].text.link.url, "https://github.com/example/driftfolio-Web-Template");
});

test("template guide does not invent a repository or accept credentials in links", () => {
  assert.ok(buildTemplateGuide().every(item => !(item[item.type].rich_text || []).some(text => text.text.link)));
  assert.throws(() => buildTemplateGuide({ repoUrl: "https://name:password@example.com/repo" }), /without credentials/);
  assert.throws(() => buildTemplateGuide({ repoUrl: "javascript:alert(1)" }), /HTTPS/);
  assert.throws(() => buildTemplateGuide({ templateVersion: "\ninvalid" }), /templateVersion/);
});

test("view presets use actual property IDs, supported configuration and intended filters", () => {
  const all = Object.fromEntries(["Content", "Journey", "JourneyPhoto", "About"].map(name => [name, viewPresets(name, sourceProperties(name))]));
  assert.deepEqual(Object.values(all).map(views => views.length), [4, 2, 2, 3]);
  assert.deepEqual(all.Content.find(view => view.name === "文章").filter, { property: "ContentType", select: { equals: "blog" } });
  assert.deepEqual(all.Content.find(view => view.name === "草稿").filter, { property: "Published", checkbox: { equals: false } });
  assert.deepEqual(all.Journey.find(view => view.name === "视频").filter.or.map(filter => filter.select.equals), ["vlog", "anime-edit"]);
  const gallery = all.JourneyPhoto.find(view => view.type === "gallery");
  assert.deepEqual(gallery.configuration.cover, { type: "page_cover" });
  assert.equal(gallery.configuration.cover_aspect, "contain");
  for (const [name, views] of Object.entries(all)) {
    const known = new Set(Object.values(sourceProperties(name)).map(property => property.id));
    for (const view of views) {
      assert.equal(view.configuration.type, view.type);
      assert.equal(view.database_id, undefined);
      assert.equal(view.data_source_id, undefined);
      const properties = view.configuration.properties;
      assert.equal(properties.length, known.size);
      assert.equal(new Set(properties.map(property => property.property_id)).size, known.size);
      assert.ok(properties.every(property => known.has(property.property_id)));
      assert.ok(properties.find(property => property.property_id === "title").visible);
    }
  }
});

test("view presets reject schema definitions without retrieved property IDs", () => {
  assert.throws(() => viewPresets("Content", schemaDefinitions().Content), /property ID/);
  assert.throws(() => viewPresets("Missing", {}), /Unknown template database/);
});
