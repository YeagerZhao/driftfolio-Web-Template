import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { contractSchemas } from "../dist/schemas.js";

test("runtime schemas are synchronized with the reviewed OpenAPI contract", async () => {
  const source = JSON.parse(await readFile(new URL("../schema/content.openapi.json", import.meta.url), "utf8"));
  assert.deepEqual(contractSchemas, source.components.schemas, "Run contracts:generate after changing the OpenAPI schemas");
});
