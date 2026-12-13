import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { NOTION_API_VERSION, SOURCE_ENV, CMS_SCHEMA_VERSION, schemaProblems } from "./schema.mjs";
export const projectRoot=fileURLToPath(new URL("../../",import.meta.url));
export function loadEnvironment() { for(const name of [".env.local",".env"]){ try { process.loadEnvFile(path.join(projectRoot,name)); }catch(error){if(error.code!=="ENOENT")throw error;} } }
export function parseOptions(argv, allowed={}) {
  const result={};
  for(let i=0;i<argv.length;i++) { const token=argv[i];if(!token.startsWith("--")||!Object.hasOwn(allowed,token.slice(2)))throw new Error("Unknown option "+token);const name=token.slice(2);if(Object.hasOwn(result,name))throw new Error("Repeated option "+token);if(allowed[name]==="value"){const value=argv[++i];if(!value||value.startsWith("--"))throw new Error(token+" needs a value");result[name]=value;}else result[name]=true; }
  return result;
}
export function normalizeNotionId(value) { const raw=String(value||"").split("?")[0].replace(/-/g,"");const match=raw.match(/[0-9a-f]{32}$/i);if(!match)throw new Error("Expected a Notion ID or page URL");const id=match[0].toLowerCase();return [id.slice(0,8),id.slice(8,12),id.slice(12,16),id.slice(16,20),id.slice(20)].join("-"); }
export async function getClient() { const key=process.env.NOTION_API_KEY;if(!key)throw new Error("NOTION_API_KEY is required; configure it locally, never in source control");const {Client}=await import("@notionhq/client");return new Client({auth:key,notionVersion:NOTION_API_VERSION,timeoutMs:20000}); }
export async function collectPages(read) { const results=[],seen=new Set();let cursor;for(;;){const page=await read(cursor);results.push(...page.results);if(!page.has_more)return results;if(!page.next_cursor||seen.has(page.next_cursor))throw new Error("Invalid Notion pagination cursor");seen.add(page.next_cursor);cursor=page.next_cursor;} }
export async function readManifest(file=path.join(projectRoot,".local/notion-setup.json")) { try {const value=JSON.parse(await fs.readFile(file,"utf8"));if(value.schemaVersion!==CMS_SCHEMA_VERSION||!value.sources||typeof value.sources!=="object")throw new Error("Unsupported setup manifest version");return value;}catch(error){if(error.code==="ENOENT")return {schemaVersion:CMS_SCHEMA_VERSION,sources:{}};throw error;} }
const transientFileErrors = new Set(["EPERM", "EACCES", "EBUSY"]);
const fileRetryDelays = [25, 75, 150, 300, 600];

/** Retry transient Windows sharing locks without deleting the destination.
 * Injectable rename/sleep functions keep real-file failure tests deterministic. */
export async function renameWithRetry(source, destination, {
  rename = fs.rename,
  sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds)),
  delays = fileRetryDelays,
} = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      await rename(source, destination);
      return;
    } catch (error) {
      if (!transientFileErrors.has(error.code) || attempt >= delays.length) throw error;
      await sleep(delays[attempt]);
    }
  }
}

async function atomicWriteText(file, text, renameOptions) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temp = file + "." + process.pid + "." + randomUUID() + ".tmp";
  try {
    await fs.writeFile(temp, text, { mode: 0o600, flag: "wx" });
    await renameWithRetry(temp, file, renameOptions);
  } finally {
    await fs.unlink(temp).catch(error => { if (error.code !== "ENOENT") throw error; });
  }
}

export async function atomicJson(file, value, renameOptions) {
  await atomicWriteText(file, JSON.stringify(value, null, 2) + "\n", renameOptions);
}

export function configuredSources(env=process.env,manifest={sources:{}}) {const result={};for(const [name,key]of Object.entries(SOURCE_ENV)){const configured=env[key]?normalizeNotionId(env[key]):null, saved=manifest.sources[name]?.dataSourceId?normalizeNotionId(manifest.sources[name].dataSourceId):null;if(configured&&saved&&configured!==saved)throw new Error(key+" conflicts with the local setup manifest; use an independent manifest for a different CMS");if(configured||saved)result[name]=configured||saved;}return result;}
export async function readSources(notion,ids) { const sources={};for(const name of Object.keys(SOURCE_ENV)){if(!ids[name])throw new Error(SOURCE_ENV[name]+" is required (the value is a data source ID)");sources[name]=await notion.dataSources.retrieve({data_source_id:ids[name]});}return sources; }
export function validateSources(sources,ids) {return Object.keys(SOURCE_ENV).flatMap(name=>schemaProblems(name,sources[name]?.properties,ids.Journey));}
export async function appendEnv(file, values, renameOptions) {
  let text = "";
  try { text = await fs.readFile(file, "utf8"); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  const missing = [];
  for (const [key, value] of Object.entries(values)) {
    const lines = text.split(/\r?\n/);
    const matches = lines.map((line, index) => ({ line, index })).filter(item => new RegExp("^\\s*" + key + "\\s*=").test(item.line));
    if (matches.length > 1) throw new Error("Duplicate configuration " + key);
    if (matches.length) {
      const current = matches[0].line.slice(matches[0].line.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "");
      if (current && current !== value) throw new Error("Refusing to overwrite existing " + key);
      if (!current) lines[matches[0].index] = key + "=" + value;
      text = lines.join("\n");
    } else missing.push(key + "=" + value);
  }
  const result = text.trimEnd() + "\n" + missing.join("\n") + (missing.length ? "\n" : "");
  await atomicWriteText(file, result, renameOptions);
}

export function friendlyFailure(error) {const message=String(error?.message||error);return message.replace(/(?:secret_|ntn_)[A-Za-z0-9_-]+/g,"[redacted token]");}
