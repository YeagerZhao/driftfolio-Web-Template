import "server-only";
import { createHash } from "node:crypto";
import { NOTION_API_VERSION, NOTION_SOURCE_ENV, sourceId } from "./config";

/** Isolate persisted query results when a deployment switches CMS sources.
 * Credentials are intentionally excluded, so rotating a token for the same
 * authorized sources does not produce another cache namespace. */
export function notionCacheScope(): string {
  const sourceIds = NOTION_SOURCE_ENV.map(name =>
    (sourceId(name) || "").trim().replaceAll("-", "").toLowerCase()
  );
  const identity = JSON.stringify({ apiVersion: NOTION_API_VERSION, sourceIds });
  return "notion-cms-" + createHash("sha256").update(identity).digest("hex");
}
