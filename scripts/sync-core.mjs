import fs from "node:fs/promises";
import path from "node:path";
import {createHash} from "node:crypto";
const root=path.resolve(import.meta.dirname,".."),args=process.argv.slice(2);
const hash=data=>createHash("sha256").update(data.toString("utf8").replace(/\r\n/g,"\n")).digest("hex");
const manifest=JSON.parse(await fs.readFile(path.join(root,"core-files.json"),"utf8"));
const targetArg=args[args.indexOf("--target")+1];
if(!args.includes("--target")||!targetArg)throw Error("Usage: node scripts/sync-core.mjs --target <prepared-consumer> [--apply]");
const target=path.resolve(targetArg);
if(target===root)throw Error("Source and consumer must be different directories");
let consumer;
try{consumer=JSON.parse(await fs.readFile(path.join(target,".notion-site-consumer.json"),"utf8"));}catch{throw Error("Consumer must first complete the adoption guide and provide .notion-site-consumer.json");}
if(![manifest.template,"notion-site-starter"].includes(consumer.template)||consumer.configVersion!==1)throw Error("Consumer configuration is not compatible");
const changes=[], conflicts=[];
for(const record of manifest.files){
 if(!/^(src\/server\/|packages\/contracts\/)/.test(record.path)||record.path.includes("..")||record.path.includes("\\"))throw Error("Unsafe core manifest path");
 const source=path.join(root,record.path),destination=path.resolve(target,record.path);
 if(!destination.startsWith(target+path.sep))throw Error("Target escapes consumer");
 const bytes=await fs.readFile(source);
 if(hash(bytes)!==record.sha256)throw Error("Core manifest is stale: "+record.path);
 let existing=null;try{existing=hash(await fs.readFile(destination));}catch(error){if(error.code!=="ENOENT")throw error;}
 if(existing!==record.sha256){ if(existing !== null && consumer.coreHashes?.[record.path] !== existing) conflicts.push(record.path); changes.push({record,source,destination}); }
}
if(conflicts.length)throw Error("Locally changed or unadopted core files require review: " + conflicts.join(", "));
if(args.includes("--apply")){
 for(const change of changes){await fs.mkdir(path.dirname(change.destination),{recursive:true});await fs.copyFile(change.source,change.destination);}
 consumer.template=manifest.template;
 consumer.templateVersion=manifest.templateVersion;
 consumer.coreHashes=Object.fromEntries(manifest.files.map(record=>[record.path,record.sha256]));
 await fs.writeFile(path.join(target,".notion-site-consumer.json"),JSON.stringify(consumer,null,2)+"\n");
}
console.log(JSON.stringify({mode:args.includes("--apply")?"applied":"plan",version:manifest.templateVersion,target,files:changes.map(x=>x.record.path)},null,2));
