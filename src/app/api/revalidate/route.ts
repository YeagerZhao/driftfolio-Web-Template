import { NextRequest, NextResponse } from "next/server";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { getRevalidatePaths, revalidateSiteContent } from "@/server/cache";

const headers = { "Cache-Control": "no-store" };

// Single-deployment cache invalidation is repeat-safe and needs no server-side journal.
export async function POST(request: NextRequest) {
  const expected = process.env.REVALIDATE_SECRET;
  const supplied = request.headers.get("x-revalidate-secret") || request.headers.get("authorization")?.replace(/^Bearer /, "") || "";
  if (!expected) return NextResponse.json({ error: "REVALIDATE_SECRET is not configured" }, { status: 503, headers });
  const a = Buffer.from(expected), b = Buffer.from(supplied);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  let body;
  try {
    const reader = request.body?.getReader();
    let length = 0;
    const chunks: Uint8Array[] = [];
    if (reader) for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      length += value.byteLength;
      if (length > 65536) { await reader.cancel(); return NextResponse.json({ error: "Refresh request is too large" }, { status: 413, headers }); }
      chunks.push(value);
    }
    body = length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Invalid request body");
  } catch { return NextResponse.json({ error: "Invalid refresh request" }, { status: 400, headers }); }
  const paths = getRevalidatePaths(body);
  if (!paths.length) return NextResponse.json({ error: "No valid paths provided" }, { status: 400, headers });
  const eventId = body.eventId ?? randomUUID();
  if (typeof eventId !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(eventId) ||
      (body.occurredAt !== undefined && (typeof body.occurredAt !== "string" || !Number.isFinite(Date.parse(body.occurredAt))))) {
    return NextResponse.json({ error: "Invalid refresh identity", retryable: false }, { status: 400, headers });
  }
  try {
    const tags = revalidateSiteContent(paths);
    const revalidatedAt = new Date().toISOString();
    const receipt = { eventId, status: "invalidated", scope: "site", invalidatedAt: revalidatedAt, prewarmed: false };
    return NextResponse.json({ revalidated: true, paths, tags, revalidatedAt, eventId, receipt }, { headers });
  } catch { return NextResponse.json({ error: "Content refresh incomplete", eventId, retryable: true }, { status: 503, headers }); }
}
