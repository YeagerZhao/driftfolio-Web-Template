import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validTime = (value) => typeof value === "string" && Number.isFinite(Date.parse(value));
const retryStatuses = new Set([408, 425, 429]);
const receiptFields = ["eventId", "status", "scope", "invalidatedAt", "protocol", "prewarmed", "apiStage", "webStage", "appliedRevision", "webAcknowledgedAt"];
const pick = (source, names) => Object.fromEntries(names.filter((key) => source && Object.hasOwn(source, key)).map((key) => [key, source[key]]));

export function createRefreshJob({ site, paths, eventId = randomUUID(), occurredAt = new Date().toISOString() }) {
  const url = new URL(site);
  if (url.username || url.password || url.search || url.hash || !["http:", "https:"].includes(url.protocol)) throw new Error("Invalid refresh site URL");
  if (url.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) throw new Error("Remote refresh requires HTTPS");
  if (!uuid.test(eventId) || !validTime(occurredAt)) throw new Error("Invalid refresh event identity");
  if (paths !== undefined && (!Array.isArray(paths) || !paths.length || paths.length > 20 || paths.some((item) => typeof item !== "string" || !item.startsWith("/") || item.startsWith("//") || item.includes("://") || item.length > 200))) throw new Error("Invalid refresh paths");
  return { schemaVersion: 1, site: url.toString().replace(/\/$/, ""), event: { eventId, occurredAt, ...(paths ? { paths: [...paths] } : {}) }, createdAt: new Date().toISOString(), status: "prepared", attempts: [], receipt: null };
}

/** Authentication, raw response bodies and raw error messages are never persisted. */
export async function saveRefreshJob(file, job) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${randomUUID()}.tmp`;
  try { await fs.writeFile(temp, `${JSON.stringify(job, null, 2)}\n`, { encoding: "utf8", mode: 0o600 }); await fs.rename(temp, file); }
  finally { await fs.unlink(temp).catch(() => {}); }
}

export async function loadRefreshJob(file) {
  if ((await fs.stat(file)).size > 1024 * 1024) throw new Error("Refresh receipt exceeds the local size budget");
  const saved = JSON.parse(await fs.readFile(file, "utf8"));
  if (saved.schemaVersion !== 1 || !saved.event || !Array.isArray(saved.attempts)) throw new Error("Invalid refresh receipt file");
  const clean = createRefreshJob({ site: saved.site, paths: saved.event.paths, eventId: saved.event.eventId, occurredAt: saved.event.occurredAt });
  if (!validTime(saved.createdAt) || !["prepared", "incomplete", "complete", "failed"].includes(saved.status)) throw new Error("Invalid refresh receipt state");
  clean.createdAt = saved.createdAt; clean.status = saved.status;
  clean.attempts = saved.attempts.map((attempt) => pick(attempt, ["startedAt", "finishedAt", "httpStatus", "retryable", "code", "apiStage", "webStage"]));
  clean.receipt = saved.receipt ? pick(saved.receipt, receiptFields) : null;
  return clean;
}

function validSiteReceipt(receipt, eventId) {
  return receipt?.eventId === eventId && receipt.status === "invalidated" && receipt.scope === "site" && validTime(receipt.invalidatedAt) && receipt.prewarmed === false;
}
function completedReceipt(body, eventId) {
  const strings = (value) => Array.isArray(value) && value.every((item) => typeof item === "string");
  if (body?.revalidated !== true || !strings(body.paths) || !body.paths.length || !strings(body.tags) || !validTime(body.revalidatedAt) || (body.eventId !== undefined && body.eventId !== eventId)) return null;
  if (validSiteReceipt(body.receipt, eventId) && body.eventId === eventId) return pick(body.receipt, receiptFields);
  // The original deployed Next endpoint predates receipts and ignores caller identity.
  if (body.receipt === undefined && body.eventId === undefined) return { eventId, status: "invalidated", scope: "site", invalidatedAt: body.revalidatedAt, protocol: "legacy-site", prewarmed: false };
  return null;
}
export function isCompletedRefresh(body, eventId) { return completedReceipt(body, eventId) !== null; }
function historicalCompletedReceipt(receipt, eventId) {
  return receipt?.eventId === eventId && receipt.status === "applied" && receipt.apiStage === "verified" && receipt.webStage === "acknowledged" && typeof receipt.appliedRevision === "string" && receipt.appliedRevision.length > 0 && validTime(receipt.webAcknowledgedAt) && receipt.prewarmed === false;
}

async function readResponse(response) {
  const reader = response.body?.getReader(); if (!reader) return null;
  const chunks = []; let length = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; length += value.byteLength; if (length > 65536) { await reader.cancel(); return null; } chunks.push(value); }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return null; }
}

export async function executeRefreshJob(job, { secret, save, fetchImpl = fetch, maxAttempts = 3, timeoutMs = 75_000, retryDelayMs = 1000, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) } = {}) {
  if (typeof secret !== "string" || !secret) throw new Error("REVALIDATE_SECRET is required");
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 5) throw new Error("Refresh attempts must be between 1 and 5");
  if (typeof save !== "function") throw new Error("A durable local receipt writer is required");
  if (job.status === "complete") {
    if (!validSiteReceipt(job.receipt, job.event.eventId) && !historicalCompletedReceipt(job.receipt, job.event.eventId)) throw new Error("Saved completion receipt is invalid");
    return job.receipt;
  }
  await save(job); // Persist identity before the first network request, including on resume.
  for (let index = 0; index < maxAttempts; index++) {
    const attempt = { startedAt: new Date().toISOString(), httpStatus: null, retryable: false, code: "NETWORK_ERROR" };
    let response, body;
    try {
      response = await fetchImpl(`${job.site}/api/revalidate`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` }, body: JSON.stringify(job.event), redirect: "error", signal: AbortSignal.timeout(timeoutMs) });
      attempt.httpStatus = response.status;
      body = await readResponse(response);
      if (response.ok && isCompletedRefresh(body, job.event.eventId)) {
        attempt.code = "ACKNOWLEDGED"; attempt.finishedAt = new Date().toISOString();
        job.attempts.push(attempt); job.receipt = completedReceipt(body, job.event.eventId); job.status = "complete";
        await save(job); return job.receipt;
      }
      const error = body?.error;
      const details = body?.details ?? (error && typeof error === "object" ? error.details : null);
      for (const key of ["apiStage", "webStage"]) if (typeof details?.[key] === "string" && ["invalidated", "verified", "failed", "pending", "acknowledged"].includes(details[key])) attempt[key] = details[key];
      attempt.retryable = !response.ok && body?.retryable !== false && error?.retryable !== false && (response.status >= 500 || retryStatuses.has(response.status));
      const code = error && typeof error === "object" ? error.code : null;
      attempt.code = response.ok ? "INVALID_COMPLETION_RECEIPT" : typeof code === "string" && /^[A-Z0-9_]{1,80}$/.test(code) ? code : `HTTP_${response.status}`;
    } catch {
      // A lost response may follow an accepted operation: preserve identity and retry only this event.
      attempt.retryable = true;
    }
    attempt.finishedAt = new Date().toISOString(); job.attempts.push(attempt);
    job.status = attempt.retryable ? "incomplete" : "failed"; await save(job);
    if (!attempt.retryable || index + 1 === maxAttempts) break;
    await sleep(retryDelayMs * (index + 1));
  }
  throw new Error(`Refresh incomplete (${job.attempts.at(-1)?.code}); event ${job.event.eventId} is saved for --resume`);
}
