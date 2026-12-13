import fs from "node:fs/promises";
import path from "node:path";
import {createHash} from "node:crypto";
const root=path.resolve(import.meta.dirname,".."),files=[];
const excluded=new Set(["dist","node_modules","tests","scripts"]);
async function walk(relative){for(const e of await fs.readdir(path.join(root,relative),{withFileTypes:true})){if(excluded.has(e.name))continue;const p=relative+"/"+e.name;if(e.isDirectory())await walk(p);else if(/\.(?:ts|json)$/.test(e.name)){if(p.includes("/demo")||p.includes("gallery-image-")||p.endsWith("/source.ts")||p.endsWith("/index.ts")&&p==="src/server/content/index.ts"||p.endsWith("/gallery.ts")||p.endsWith("/site-warmup.ts")||p.endsWith("/media-index.ts"))continue;files.push({path:p,sha256:createHash("sha256").update((await fs.readFile(path.join(root,p),"utf8")).replace(/\r\n/g,"\n")).digest("hex")});}}}
await walk("src/server");await walk("packages/contracts");
await fs.writeFile(path.join(root,"core-files.json"),JSON.stringify({template:"driftfolio-Web-Template",templateVersion:"0.1.0",adoptionRequired:true,files:files.sort((a,b)=>a.path.localeCompare(b.path))},null,2)+"\n");
console.log("Recorded "+files.length+" generic core files.");
