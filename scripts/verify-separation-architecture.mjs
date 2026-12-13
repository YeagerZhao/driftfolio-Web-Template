import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

async function filesBelow(directory) {
  const result = [];
  for (const entry of await fs.readdir(directory, { withFileTypes: true }).catch((error) => { if (error.code === "ENOENT") return []; throw error; })) {
    if (["node_modules", "dist", ".next"].includes(entry.name)) continue;
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) result.push(...await filesBelow(target));
    else if (/\.(?:[cm]?[jt]sx?)$/.test(entry.name)) result.push(target);
  }
  return result;
}
function parse(source, filename) { return ts.createSourceFile(filename, source, ts.ScriptTarget.Latest, true, filename.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS); }
function clientDirective(parsed) { return parsed.statements.some((node) => ts.isExpressionStatement(node) && ts.isStringLiteral(node.expression) && node.expression.text === "use client"); }
function imports(parsed) {
  const result = [];
  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) result.push({ node, value: node.moduleSpecifier.text });
    if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.getText(parsed) === "require") && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) result.push({ node, value: node.arguments[0].text });
    ts.forEachChild(node, visit);
  };
  visit(parsed); return result;
}
export function inspectModule(source, filename, boundary) {
  const parsed = parse(source, filename), violations = [];
  const client = boundary === "client" || clientDirective(parsed);
  const presentation = boundary === "ui" || client;
  const report = (node, message) => violations.push({ file: filename.replaceAll("\\", "/"), line: parsed.getLineAndCharacterOfPosition(node.getStart(parsed)).line + 1, message });
  for (const { node, value } of imports(parsed)) {
    const internalServer = value.startsWith("@/server/") || value === "@/server" || (value.startsWith(".") && /(?:^|\/)server(?:\/|$)/.test(value));
    if (presentation && (internalServer || /(?:^@notionhq\/|^ali-oss$|^server-only$|^node:|(?:^|\/)apps\/content-api(?:\/|$)|(?:^|\/)lib\/notion(?:\/|$))/.test(value))) report(node, `UI/client imports server implementation: ${value}`);
    if (client && /^(?:next-intl\/server|react-dom\/server|next\/(?:headers|server|cache))$/.test(value)) report(node, `Client imports a server runtime: ${value}`);
    if (boundary === "contracts" && /^(?:next(?:\/|$)|react(?:-dom)?(?:\/|$)|@notionhq\/|ali-oss$|node:|server-only$)/.test(value)) report(node, `Contracts import an application runtime: ${value}`);
    if (boundary === "contracts" && /(?:^|\/)(?:apps|src\/server)(?:\/|$)/.test(value)) report(node, `Contracts depend on application implementation: ${value}`);
  }
  const visit = (node) => {
    let env;
    if (ts.isPropertyAccessExpression(node) && node.expression.getText(parsed) === "process.env") env = node.name.text;
    if (ts.isElementAccessExpression(node) && node.expression.getText(parsed) === "process.env" && node.argumentExpression && ts.isStringLiteralLike(node.argumentExpression)) env = node.argumentExpression.text;
    if (env && presentation && env !== "NODE_ENV" && !env.startsWith("NEXT_PUBLIC_")) report(node, `UI/client accesses private environment: ${env}`);
    if (env && boundary === "contracts") report(node, `Contracts read runtime environment: ${env}`);
    if (ts.isVariableDeclaration(node) && ts.isObjectBindingPattern(node.name) && node.initializer?.getText(parsed) === "process.env" && (presentation || boundary === "contracts")) {
      for (const item of node.name.elements) {
        const name = item.propertyName?.getText(parsed) || item.name.getText(parsed);
        if (boundary === "contracts" || (name !== "NODE_ENV" && !name.startsWith("NEXT_PUBLIC_"))) report(item, `Private environment destructuring crosses ${boundary} boundary: ${name}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(parsed); return violations;
}
export async function checkArchitecture(root = process.cwd()) {
  const violations = [], counts = { server: 0, ui: 0, clientGraph: 0, presentationGraph: 0, contracts: 0 };
  const sourceFiles = await filesBelow(path.join(root, "src"));
  const source = new Map(await Promise.all(sourceFiles.map(async (file) => [file, await fs.readFile(file, "utf8")])));
  const clientRoots = [];
  for (const [file, text] of source) {
    const relative = path.relative(root, file).replaceAll("\\", "/");
    const boundary = relative.startsWith("src/ui/") ? "ui" : "server";
    counts[boundary]++; violations.push(...inspectModule(text, relative, boundary));
    if (boundary === "ui") clientRoots.push({ file, boundary: "ui" });
    if (clientDirective(parse(text, relative))) clientRoots.push({ file, boundary: "client" });
  }
  const seen = new Set(), queue = [...clientRoots];
  while (queue.length) {
    const { file, boundary } = queue.shift(), key = `${boundary}:${file}`; if (seen.has(key) || !source.has(file)) continue; seen.add(key);
    const text = source.get(file), relative = path.relative(root, file);
    violations.push(...inspectModule(text, relative, boundary));
    for (const { value } of imports(parse(text, relative))) {
      const base = value.startsWith("@/") ? path.join(root, "src", value.slice(2)) : value.startsWith(".") ? path.resolve(path.dirname(file), value) : null;
      if (!base) continue;
      const resolved = [base, `${base}.ts`, `${base}.tsx`, `${base}.mjs`, `${base}.js`, path.join(base, "index.ts"), path.join(base, "index.tsx")].find((candidate) => source.has(candidate));
      if (resolved) queue.push({ file: resolved, boundary });
    }
  }
  counts.clientGraph = [...seen].filter((key) => key.startsWith("client:")).length;
  counts.presentationGraph = [...seen].filter((key) => key.startsWith("ui:")).length;
  for (const file of await filesBelow(path.join(root, "packages/contracts/src"))) { counts.contracts++; violations.push(...inspectModule(await fs.readFile(file, "utf8"), path.relative(root, file), "contracts")); }
  if (!sourceFiles.length || !counts.contracts) violations.push({ file: "src", line: 1, message: "Missing Web or contract sources" });
  const unique = [...new Map(violations.map((item) => [`${item.file}:${item.line}:${item.message}`, item])).values()];
  return { mode: "single-next-deployment", counts, violations: unique };
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) { const result = await checkArchitecture(); console.log(JSON.stringify(result, null, 2)); if (result.violations.length) process.exitCode = 1; }
