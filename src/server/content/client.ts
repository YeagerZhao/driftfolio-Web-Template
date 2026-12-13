import "server-only";
import { randomUUID } from "node:crypto";
import { parseContract } from "@notion-site/contracts";
import type { SchemaTypes } from "@notion-site/contracts";
import { hash, mediaRef } from "@/server/images/resources";
import type { MediaInput } from "./source-types";

/** Same-process content boundary: no HTTP service or service tokens. */
export function contentEnvelope<Name extends keyof SchemaTypes>(name:Name,data:unknown):SchemaTypes[Name]{
  return parseContract(name,{data,meta:{schemaVersion:"1",revision:hash(data).slice(0,40),generatedAt:new Date().toISOString(),requestId:randomUUID()}});
}
export function registerMedia(input:MediaInput){return mediaRef(input);}
