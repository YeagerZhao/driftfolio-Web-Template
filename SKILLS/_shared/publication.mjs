import fs from "node:fs/promises";
import path from "node:path";

export async function listAllChildren(notion, blockId, request = (_label, run) => run()) {
  const results = [];
  const seen = new Set();
  let cursor;
  do {
    const page = await request("read blocks", () => notion.blocks.children.list({ block_id: blockId, page_size: 100, start_cursor: cursor }));
    results.push(...page.results);
    if (!page.has_more) break;
    if (!page.next_cursor || seen.has(page.next_cursor)) throw new Error("Invalid Notion block pagination cursor");
    seen.add(page.next_cursor);
    cursor = page.next_cursor;
  } while (cursor);
  return results;
}

export async function readBlockTree(notion, pageId, request) {
  const blocks = await listAllChildren(notion, pageId, request);
  // Sequential reads obey the publisher's throttle and snapshot every depth.
  for (const block of blocks) {
    if (block.has_children) block.children = await readBlockTree(notion, block.id, request);
  }
  return blocks;
}

export function blockSignature(block) {
  const value = block[block.type] || {};
  const plain = (rt = []) => rt.map((item) => item.text?.content ?? item.plain_text ?? item.equation?.expression ?? "").join("");
  return {
    type: block.type,
    text: plain(value.rich_text),
    cells: value.cells?.map(plain),
    url: value.external?.url || value.url,
    children: (block.children || value.children || []).map(blockSignature),
  };
}

/** Metadata edits never append. Replacement keeps old blocks until read-back succeeds. */
export async function updateContentPage({ notion, pageId, properties, blocks = [], mode, snapshotDir, request = (_label, run) => run() }) {
  if (mode === "metadata") {
    return request("update properties", () => notion.pages.update({ page_id: pageId, properties }));
  }
  if (mode !== "replace") throw new Error("Unknown content update mode");
  const oldPage = await request("snapshot page", () => notion.pages.retrieve({ page_id: pageId }));
  const oldBlocks = await readBlockTree(notion, pageId, request);
  const oldIds = new Set(oldBlocks.map((block) => block.id));
  const state = { pageId, savedAt: new Date().toISOString(), status: "prepared", oldPage, oldBlocks, newIds: [] };
  const filename = path.join(snapshotDir, `${pageId}-${Date.now()}.json`);
  await fs.mkdir(snapshotDir, { recursive: true });
  const save = () => fs.writeFile(filename, JSON.stringify(state, null, 2), "utf8");
  await save();
  let propertiesCommitAttempted = false;
  try {
    for (let offset = 0; offset < blocks.length; offset += 100) {
      const result = await request("append replacement", () => notion.blocks.children.append({ block_id: pageId, children: blocks.slice(offset, offset + 100) }));
      state.newIds.push(...result.results.map((block) => block.id));
      state.status = "writing";
      await save();
    }
    const actual = (await readBlockTree(notion, pageId, request)).filter((block) => !oldIds.has(block.id));
    if (JSON.stringify(actual.map(blockSignature)) !== JSON.stringify(blocks.map(blockSignature))) {
      throw new Error("Notion read-back did not match the replacement body");
    }
    state.status = "verified";
    await save();
    for (const block of oldBlocks) {
      await request("retire previous block", () => notion.blocks.delete({ block_id: block.id }));
    }
    propertiesCommitAttempted = true;
    const page = await request("commit properties", () => notion.pages.update({ page_id: pageId, properties }));
    state.status = "complete";
    await save();
    return page;
  } catch (error) {
    state.status = "recovering";
    state.error = error.message;
    await save();
    try {
      // Read before cleanup: an append might have reached Notion before a timeout.
      const current = await listAllChildren(notion, pageId, request);
      for (const block of current.filter((item) => !oldIds.has(item.id))) {
        await request("remove incomplete replacement", () => notion.blocks.delete({ block_id: block.id }));
      }
      for (const block of oldBlocks) {
        await request("restore previous block", () => notion.blocks.update({ block_id: block.id, archived: false }));
      }
      // A timeout may occur after Notion has accepted the metadata update.
      if (propertiesCommitAttempted) {
        const previousProperties = {};
        for (const name of Object.keys(properties)) {
          const value = oldPage.properties[name];
          if (!value) continue;
          const type = value.type;
          if (["title", "rich_text"].includes(type)) {
            previousProperties[name] = { [type]: value[type].map(({ type: kind, text, equation, mention, annotations }) => ({ type: kind, ...(text ? { text } : {}), ...(equation ? { equation } : {}), ...(mention ? { mention } : {}), annotations })) };
          } else if (["select", "status"].includes(type)) {
            previousProperties[name] = { [type]: value[type] ? { id: value[type].id } : null };
          } else if (type === "multi_select") {
            previousProperties[name] = { multi_select: value.multi_select.map(({ id }) => ({ id })) };
          } else if (["date", "checkbox", "url", "number", "files"].includes(type)) {
            previousProperties[name] = { [type]: value[type] };
          }
        }
        await request("restore previous properties", () => notion.pages.update({ page_id: pageId, properties: previousProperties }));
      }
      state.status = "rolled-back";
      await save();
    } catch (recoveryError) {
      state.status = "recovery-required";
      state.recoveryError = recoveryError.message;
      await save();
      throw new Error(`Publication failed; recovery snapshot: ${filename}`, { cause: error });
    }
    throw new Error(`Publication failed and the previous body was restored. Snapshot: ${filename}`, { cause: error });
  }
}
