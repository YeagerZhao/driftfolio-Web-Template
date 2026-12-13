import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
const root=path.resolve(import.meta.dirname,"..");
const ignored=new Set([".git","node_modules",".next",".local",".vercel","dist","coverage"]);
const release = process.argv.includes("--release");
const failures=[];
async function inspect(dir){
 for(const item of await fs.readdir(dir,{withFileTypes:true})){
  if(ignored.has(item.name))continue;
  const file=path.join(dir,item.name),relative=path.relative(root,file).replaceAll("\\","/");
  if(item.isDirectory()){await inspect(file);continue;}
  if(!/\.(?:tsx?|m?js|json|css|svg|md|ya?ml)$/.test(item.name) && relative !== ".env.example")continue;
  if(relative === "scripts/verify-distribution.mjs") continue;
  const body=await fs.readFile(file,"utf8");
  if(/(?:\/sonny\/|\.vercel\/project\.json|[A-Z]:[\\/]+Users[\\/]+)/i.test(body))failures.push(relative+": private identity or scene reference");
  if(/(?:gh[pousr]_|github_pat_)[a-zA-Z0-9_]{20,}/.test(body)||/(?:ntn_|secret_)[A-Za-z0-9]{24,}/.test(body)||/AKIA[A-Z0-9]{16}/.test(body)||/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(body))failures.push(relative+": possible credential");
 }
}
await inspect(root);
// A developer may have ignored local settings. Never allow them in the Git index.
if ((await fs.readdir(root)).includes(".git")) {
  const files = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" });
  for (const file of files.split("\0")) {
    if (file !== ".env.example" && /(^|\/)(?:\.env(?:\.[^/]*)?$|\.(?:local|vercel)\/|\.geminikey$)/.test(file)) {
      failures.push(file + ": private file tracked in Git");
    }
  }
}
for(const file of ["gallery-image-metadata.json","gallery-image-previews.json"]){
 const data=JSON.parse(await fs.readFile(path.join(root,"src/server/content",file),"utf8"));
 if(data.entries.length)failures.push(file+": release must not bundle personal media indexes");
}
for(const forbidden of release ? [".env",".env.local",".vercel","design",".env.services.local"] : ["design"]){
 try{await fs.access(path.join(root,forbidden));failures.push(forbidden+": local identity or environment present");}catch(error){if(error.code!=="ENOENT")throw error;}
}
const core=JSON.parse(await fs.readFile(path.join(root,"core-files.json"),"utf8"));
for(const record of core.files){const text=(await fs.readFile(path.join(root,record.path),"utf8")).replace(/\r\n/g,"\n");if(createHash("sha256").update(text).digest("hex")!==record.sha256)failures.push("Stale core manifest: "+record.path);}
if(release){
 try{await fs.access(path.join(root,"LICENSE"));}catch{failures.push("LICENSE: maintainer has not selected a project license");}
 const metadata=JSON.parse(await fs.readFile(path.join(root,"template.json"),"utf8"));
 if(!metadata.licenseStatus || metadata.licenseStatus==="pending"||metadata.publicRelease!==true)failures.push("template.json: public release has not been approved");
}
console.log(JSON.stringify({ok:failures.length===0,mode:release?"public-release":"local-preparation",failures},null,2));
if(failures.length)process.exitCode=1;
