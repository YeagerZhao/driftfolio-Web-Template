import { contractSchemas } from "./schemas.js";
import { assertDocumentIntegrity } from "./document.js";
import { ContractValidationError, isRecord, validateSchema } from "./schema-runtime.js";
import type { Doc, SchemaTypes, TocEntry } from "./types.js";

function assertSemantics(value: unknown, path = "$", depth = 0): void {
  if (depth > 100) throw new ContractValidationError([{ path, message: "payload nesting exceeds budget" }]);
  if (Array.isArray(value)) { value.forEach((item, index) => assertSemantics(item, `${path}[${index}]`, depth + 1)); return; }
  if (!isRecord(value)) return;
  const fail = (message: string): never => { throw new ContractValidationError([{ path, message }]); };
  if (value.type === "link" && typeof value.href === "string" && /[\u0000-\u0020\u007f]/.test(value.href)) fail("links must not contain control characters or unescaped spaces");
  if (value.schemaVersion === "1" && Array.isArray(value.nodes) && value.truncated === false) assertDocumentIntegrity(value as Doc);
  if (isRecord(value.document) && Array.isArray(value.toc)) assertDocumentIntegrity(value.document as Doc, value.toc as TocEntry[]);
  if (typeof value.hasMore === "boolean" && Object.hasOwn(value, "nextCursor")) {
    if (value.hasMore ? typeof value.nextCursor !== "string" || !value.nextCursor : value.nextCursor !== null) fail("hasMore and nextCursor disagree");
  }
  if (Array.isArray(value.items) && isRecord(value.page) && typeof value.page.total === "number" && value.page.total < value.items.length) fail("total cannot be smaller than the current page");
  if (Array.isArray(value.translations)) {
    const locales = value.translations.map((entry) => isRecord(entry) ? entry.locale : undefined);
    if (new Set(locales).size !== locales.length) fail("translation locales must be unique");
  }
  if (typeof value.url === "string" && typeof value.kind === "string" && Object.hasOwn(value, "alt")) {
    const urls = [value.url, ...(isRecord(value.variants) ? Object.values(value.variants).filter((url): url is string => typeof url === "string") : [])];
    for (const source of urls) {
      const url = new URL(source, "https://local.invalid");
      if ([...url.searchParams.keys()].some((key) => /^x-amz-(signature|credential|security-token)$/i.test(key))) fail("media must not expose a CMS signed origin");
    }
  }
  for (const [key, item] of Object.entries(value)) assertSemantics(item, `${path}.${key}`, depth + 1);
}

export function parseContract<Name extends keyof SchemaTypes>(name: Name, value: unknown): SchemaTypes[Name] {
  let serialized: string;
  try { serialized = JSON.stringify(value); } catch { throw new ContractValidationError([{ path: "$", message: "payload must be acyclic JSON" }]); }
  if (serialized === undefined || new TextEncoder().encode(serialized).length > 8 * 1024 * 1024) throw new ContractValidationError([{ path: "$", message: "payload exceeds JSON byte budget" }]);
  const issues = validateSchema(value, contractSchemas[name], contractSchemas);
  if (issues.length) throw new ContractValidationError(issues);
  assertSemantics(value);
  return value as SchemaTypes[Name];
}

export function assertContract<Name extends keyof SchemaTypes>(name: Name, value: unknown): asserts value is SchemaTypes[Name] { parseContract(name, value); }
export function isContract<Name extends keyof SchemaTypes>(name: Name, value: unknown): value is SchemaTypes[Name] {
  try { parseContract(name, value); return true; } catch (error) { if (error instanceof ContractValidationError) return false; throw error; }
}
export const parseDocument = (value: unknown): Doc => parseContract("Doc", value);
export const validateContentChangeEvent = (value: unknown): SchemaTypes["ContentChangeEvent"] => parseContract("ContentChangeEvent", value);
