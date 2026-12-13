import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { updateContentPage } from "../SKILLS/_shared/publication.mjs";

async function removeTestDirectory(dir) {
  const relative = path.relative(path.resolve(os.tmpdir()), path.resolve(dir));
  assert.ok(relative.startsWith('site-publish-') && !relative.includes(path.sep) && !path.isAbsolute(relative));
  await fs.rm(path.resolve(dir), { recursive: true, force: true });
}

const paragraph = (text) => ({ object: "block", type: "paragraph", paragraph: { rich_text: [{ text: { content: text } }] } });
function fakeNotion(failBatch = 0) {
  const old = { ...paragraph("old body"), id: "old", archived: false };
  const blocks = [old];
  const events = [];
  let batches = 0;
  return { events,
    pages: {
      retrieve: async () => ({ id: "page", properties: {} }),
      update: async (args) => { events.push("properties"); return { id: "page", ...args }; },
    },
    blocks: {
      children: {
        list: async () => ({ results: blocks.filter((b) => !b.archived), has_more: false }),
        append: async ({ children }) => {
          batches++;
          if (batches === failBatch) throw new Error("simulated append failure");
          events.push("append");
          const added = children.map((b, i) => ({ ...b, id: `new-${batches}-${i}`, archived: false }));
          blocks.push(...added);
          return { results: added };
        },
      },
      delete: async ({ block_id }) => { events.push(`archive:${block_id}`); blocks.find((b) => b.id === block_id).archived = true; },
      update: async ({ block_id }) => { blocks.find((b) => b.id === block_id).archived = false; },
    },
    inspect: () => blocks.filter((b) => !b.archived),
  };
}

test("metadata-only update never reads or modifies body blocks", async () => {
  let bodyTouched = false;
  const notion = { pages: { update: async () => ({ id: "page" }) }, get blocks() { bodyTouched = true; throw new Error("body should be untouched"); } };
  await updateContentPage({ notion, pageId: "page", properties: {}, mode: "metadata" });
  assert.equal(bodyTouched, false);
});

test("failed second batch restores old body without duplicate partial content", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "site-publish-"));
  const notion = fakeNotion(2);
  try {
    await assert.rejects(updateContentPage({ notion, pageId: "page", properties: {}, mode: "replace", snapshotDir: dir, blocks: Array.from({ length: 101 }, (_, i) => paragraph(String(i))) }), /previous body was restored/);
    assert.deepEqual(notion.inspect().map((b) => b.id), ["old"]);
    assert.equal(notion.events.includes("properties"), false);
    const saved = JSON.parse(await fs.readFile(path.join(dir, (await fs.readdir(dir))[0]), "utf8"));
    assert.equal(saved.status, "rolled-back");
  } finally { await removeTestDirectory(dir); }
});

test("successful replacement commits after complete read-back", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "site-publish-"));
  const notion = fakeNotion();
  try {
    await updateContentPage({ notion, pageId: "page", properties: {}, mode: "replace", snapshotDir: dir, blocks: [paragraph("new body")] });
    assert.deepEqual(notion.inspect().map((b) => b.paragraph.rich_text[0].text.content), ["new body"]);
    assert.deepEqual(notion.events, ["append", "archive:old", "properties"]);
  } finally { await removeTestDirectory(dir); }
});


test('ambiguous metadata commit failure restores previous properties and body', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'site-publish-'));
  const notion = fakeNotion();
  const oldProperties = { Published: { type: 'checkbox', checkbox: true } };
  notion.pages.retrieve = async () => ({ id: 'page', properties: oldProperties });
  let metadata = true, calls = 0;
  notion.pages.update = async ({ properties }) => {
    metadata = properties.Published.checkbox;
    if (++calls === 1) throw new Error('response lost after commit');
    return { id: 'page' };
  };
  try {
    await assert.rejects(updateContentPage({ notion, pageId: 'page', properties: { Published: { checkbox: false } }, mode: 'replace', snapshotDir: dir, blocks: [paragraph('new body')] }), /previous body was restored/);
    assert.equal(metadata, true);
    assert.deepEqual(notion.inspect().map(b => b.id), ['old']);
    assert.equal(calls, 2);
  } finally { await removeTestDirectory(dir); }
});
