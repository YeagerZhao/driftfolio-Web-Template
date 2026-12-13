#!/usr/bin/env node
import path from "node:path";
import { createRefreshJob, executeRefreshJob, loadRefreshJob, saveRefreshJob } from "./revalidation.mjs";

import { loadEnvironment } from "../../tools/notion/lib.mjs";
loadEnvironment();
const args = {};
for (let index = 2; index < process.argv.length; index += 2) {
  const name = process.argv[index], value = process.argv[index + 1];
  if (!name?.startsWith("--") || !value || value.startsWith("--") || !["--site", "--paths", "--resume", "--attempts", "--receipt-dir"].includes(name)) throw new Error("Use --site <url>, --paths <comma-separated>, --resume <receipt>, --attempts <1-5>, or --receipt-dir <dir>");
  args[name.slice(2)] = value;
}
if (args.resume && (args.site || args.paths || args["receipt-dir"])) throw new Error("--resume reuses the saved target and paths; do not override them");
const job = args.resume ? await loadRefreshJob(path.resolve(args.resume)) : createRefreshJob({ site: args.site || process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000", paths: args.paths ? args.paths.split(",").map((item) => item.trim()) : undefined });
const receiptFile = args.resume ? path.resolve(args.resume) : path.resolve(args["receipt-dir"] || ".local/revalidate-events", `${job.event.eventId}.json`);
try {
  const receipt = await executeRefreshJob(job, { secret: process.env.REVALIDATE_SECRET, maxAttempts: Number(args.attempts || 3), save: (state) => saveRefreshJob(receiptFile, state) });
  console.log(JSON.stringify({ revalidated: true, eventId: receipt.eventId, status: receipt.status, scope: receipt.scope || "historical-complete", invalidatedAt: receipt.invalidatedAt, receiptFile }));
} catch (error) {
  console.error(`${error.message}\nReceipt: ${receiptFile}`); process.exitCode = 1;
}
