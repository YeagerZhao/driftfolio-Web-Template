import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { atomicJson, appendEnv } from "../tools/notion/lib.mjs";

async function withDirectory(run) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "notion-atomic-"));
  try { await run(directory); }
  finally {
    const relative = path.relative(path.resolve(os.tmpdir()), path.resolve(directory));
    assert.ok(relative.startsWith("notion-atomic-") && !relative.includes(path.sep) && !path.isAbsolute(relative));
    await fs.rm(directory, { recursive: true, force: true });
  }
}
const failure = code => Object.assign(new Error("simulated file sharing failure"), { code });

test("atomic JSON retries transient sharing failures while the old receipt stays intact", async () => {
  await withDirectory(async directory => {
    const file = path.join(directory, "receipt.json");
    const original = JSON.stringify({ status: "previous-complete" });
    await fs.writeFile(file, original);
    const errors = ["EPERM", "EACCES", "EBUSY"], waits = [];
    let attempts = 0;
    await atomicJson(file, { status: "updated" }, {
      delays: [1, 2, 3], sleep: async milliseconds => { waits.push(milliseconds); },
      rename: async (source, target) => {
        assert.equal(await fs.readFile(target, "utf8"), original);
        assert.equal(JSON.parse(await fs.readFile(source, "utf8")).status, "updated");
        if (attempts++ < errors.length) throw failure(errors[attempts - 1]);
        await fs.rename(source, target);
      },
    });
    assert.equal(attempts, 4);
    assert.deepEqual(waits, [1, 2, 3]);
    assert.deepEqual(JSON.parse(await fs.readFile(file, "utf8")), { status: "updated" });
    assert.deepEqual(await fs.readdir(directory), ["receipt.json"]);
  });
});

test("exhausted retries preserve the previous receipt and remove the temporary file", async () => {
  await withDirectory(async directory => {
    const file = path.join(directory, "receipt.json"), original = "previous receipt stays byte-for-byte";
    await fs.writeFile(file, original);
    let attempts = 0;
    await assert.rejects(atomicJson(file, { status: "replacement" }, {
      delays: [1, 2], sleep: async () => {},
      rename: async () => { attempts++; throw failure("EPERM"); },
    }), { code: "EPERM" });
    assert.equal(attempts, 3);
    assert.equal(await fs.readFile(file, "utf8"), original);
    assert.deepEqual(await fs.readdir(directory), ["receipt.json"]);
  });
});

test("non-transient rename failures do not retry or overwrite the destination", async () => {
  await withDirectory(async directory => {
    const file = path.join(directory, "receipt.json");
    await fs.writeFile(file, "old");
    let attempts = 0, sleeps = 0;
    await assert.rejects(atomicJson(file, {}, {
      rename: async () => { attempts++; throw failure("ENOENT"); }, sleep: async () => { sleeps++; },
    }), { code: "ENOENT" });
    assert.equal(attempts, 1);
    assert.equal(sleeps, 0);
    assert.equal(await fs.readFile(file, "utf8"), "old");
    assert.deepEqual(await fs.readdir(directory), ["receipt.json"]);
  });
});

test("environment updates share the same protected atomic replacement", async () => {
  await withDirectory(async directory => {
    const file = path.join(directory, ".env.local");
    const original = "NOTION_API_KEY=kept-locally\nNOTION_CONTENT_DATABASE_ID=\n";
    await fs.writeFile(file, original);
    let attempts = 0;
    await appendEnv(file, { NOTION_CONTENT_DATABASE_ID: "source-id" }, {
      delays: [1], sleep: async () => {},
      rename: async (source, target) => {
        assert.equal(await fs.readFile(target, "utf8"), original);
        if (attempts++ === 0) throw failure("EBUSY");
        await fs.rename(source, target);
      },
    });
    assert.equal(attempts, 2);
    const updated = await fs.readFile(file, "utf8");
    assert.match(updated, /NOTION_API_KEY=kept-locally/);
    assert.match(updated, /NOTION_CONTENT_DATABASE_ID=source-id/);
    assert.deepEqual(await fs.readdir(directory), [".env.local"]);
  });
});
