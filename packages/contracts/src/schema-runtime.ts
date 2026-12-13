export type JsonSchema = {
  $ref?: string;
  type?: string;
  const?: unknown;
  enum?: unknown[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  additionalProperties?: boolean | JsonSchema;
  items?: JsonSchema;
  oneOf?: JsonSchema[];
  anyOf?: JsonSchema[];
  discriminator?: { propertyName: string; mapping: Record<string, string> };
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  format?: string;
  minimum?: number;
  maximum?: number;
  minItems?: number;
  maxItems?: number;
  uniqueItems?: boolean;
  description?: string;
};

export type ContractIssue = { path: string; message: string };

export class ContractValidationError extends Error {
  readonly issues: ContractIssue[];
  constructor(issues: ContractIssue[]) {
    super(`Invalid content contract: ${issues.map((issue) => `${issue.path}: ${issue.message}`).join("; ")}`);
    this.name = "ContractValidationError";
    this.issues = issues;
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validFormat(value: string, format: string): boolean {
  if (format === "date") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }
  if (format === "date-time") {
    return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
      && validFormat(value.slice(0, 10), "date") && Number.isFinite(Date.parse(value));
  }
  if (format === "uuid") return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
  if (format === "uri") {
    if (/[\u0000-\u0020\u007f]/.test(value)) return false;
    try { const parsed = new URL(value); return !parsed.username && !parsed.password; } catch { return false; }
  }
  throw new Error(`Unsupported contract format: ${format}`);
}

/** Deliberately implements only the schema vocabulary used by this contract. */
export function validateSchema(value: unknown, schema: JsonSchema, schemas: Record<string, JsonSchema>, path = "$", depth = 0): ContractIssue[] {
  const issue = (message: string): ContractIssue[] => [{ path, message }];
  if (depth > 160) return issue("structure exceeds validation depth budget");
  const descend = (child: unknown, rule: JsonSchema, childPath = path) => validateSchema(child, rule, schemas, childPath, depth + 1);
  if (schema.$ref) {
    const name = schema.$ref.replace(/^#\/components\/schemas\//, "");
    if (!schemas[name]) throw new Error(`Unresolved contract schema: ${schema.$ref}`);
    return descend(value, schemas[name]);
  }
  if (schema.oneOf || schema.anyOf) {
    const choices = schema.oneOf || schema.anyOf || [];
    if (schema.discriminator && isRecord(value)) {
      const discriminator = value[schema.discriminator.propertyName];
      const ref = typeof discriminator === "string" && Object.hasOwn(schema.discriminator.mapping, discriminator) ? schema.discriminator.mapping[discriminator] : undefined;
      return ref ? descend(value, { $ref: ref }) : issue(`invalid ${schema.discriminator.propertyName} discriminator`);
    }
    const results = choices.map((choice) => descend(value, choice));
    const matches = results.filter((result) => result.length === 0).length;
    if (schema.oneOf ? matches === 1 : matches > 0) return [];
    return issue(schema.oneOf ? "must match exactly one allowed shape" : "must match an allowed shape");
  }
  if (Object.hasOwn(schema, "const") && value !== schema.const) return issue(`must equal ${JSON.stringify(schema.const)}`);
  if (schema.enum && !schema.enum.includes(value)) return issue("must be an allowed value");
  if (schema.type === "null") return value === null ? [] : issue("must be null");
  if (schema.type === "string") {
    if (typeof value !== "string") return issue("must be a string");
    const length = [...value].length;
    if (schema.minLength !== undefined && length < schema.minLength) return issue("string is too short");
    if (schema.maxLength !== undefined && length > schema.maxLength) return issue("string is too long");
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) return issue("string does not match the contract pattern");
    if (schema.format && !validFormat(value, schema.format)) return issue(`invalid ${schema.format}`);
    return [];
  }
  if (schema.type === "number" || schema.type === "integer") {
    if (typeof value !== "number" || !Number.isFinite(value) || (schema.type === "integer" && !Number.isInteger(value))) return issue(`must be a finite ${schema.type}`);
    if (schema.minimum !== undefined && value < schema.minimum) return issue("number is below minimum");
    if (schema.maximum !== undefined && value > schema.maximum) return issue("number exceeds maximum");
    return [];
  }
  if (schema.type === "boolean") return typeof value === "boolean" ? [] : issue("must be a boolean");
  if (schema.type === "array") {
    if (!Array.isArray(value)) return issue("must be an array");
    if (schema.minItems !== undefined && value.length < schema.minItems) return issue("array has too few items");
    if (schema.maxItems !== undefined && value.length > schema.maxItems) return issue("array has too many items");
    if (schema.uniqueItems && new Set(value.map((item) => JSON.stringify(item))).size !== value.length) return issue("array items must be unique");
    return schema.items ? value.flatMap((item, index) => descend(item, schema.items!, `${path}[${index}]`)).slice(0, 30) : [];
  }
  if (schema.type === "object") {
    if (!isRecord(value)) return issue("must be an object");
    const fields = schema.properties || {};
    const issues = (schema.required || []).filter((key) => !Object.hasOwn(value, key)).map((key) => ({ path: `${path}.${key}`, message: "required field is missing" }));
    for (const [key, item] of Object.entries(value)) {
      if (Object.hasOwn(fields, key)) issues.push(...descend(item, fields[key], `${path}.${key}`));
      else if (schema.additionalProperties === false) issues.push({ path: `${path}.${key}`, message: "unexpected field" });
      else if (isRecord(schema.additionalProperties)) issues.push(...descend(item, schema.additionalProperties, `${path}.${key}`));
      if (issues.length >= 30) break;
    }
    return issues.slice(0, 30);
  }
  throw new Error(`Unsupported contract schema type: ${schema.type}`);
}
