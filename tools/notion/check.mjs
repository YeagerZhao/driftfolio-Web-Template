#!/usr/bin/env node
import path from "node:path";
import { pathToFileURL } from "node:url";
import { CMS_SCHEMA_VERSION, NOTION_API_VERSION, SOURCE_ENV, schemaDefinitions } from "./schema.mjs";
import { loadEnvironment,parseOptions,getClient,configuredSources,readManifest,readSources,validateSources,collectPages,friendlyFailure } from "./lib.mjs";
const text=(page,key)=>(page.properties?.[key]?.rich_text||page.properties?.[key]?.title||[]).map(x=>x.plain_text??x.text?.content??"").join("");
const selected=(page,key)=>page.properties?.[key]?.select?.name;
const published=page=>page.properties?.Published?.checkbox===true;
const positive=value=>Number.isSafeInteger(value)&&value>0;
function validUrl(value){try{const url=new URL(value);return !url.username&&!url.password&&(url.protocol==="https:"||url.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(url.hostname));}catch{return false;}}
function ossUrl(value){try{return /(?:^|\.)oss(?:-[a-z0-9-]+)?\.aliyuncs\.com$/i.test(new URL(value).hostname);}catch{return false;}}
export function dataProblems(rows){
 const problems=[],keySets={Content:new Set(),Journey:new Set(),About:new Set()},journeyIds=new Set((rows.Journey||[]).filter(published).map(x=>x.id));
 for(const name of ["Content","Journey","About"]){for(const page of rows[name]||[]){const language=selected(page,"Language"),slug=text(page,"Slug"),type=selected(page,name==="Content"?"ContentType":"SectionType");const label=name+" record "+page.id;
   if(published(page)){if(!text(page,"Title"))problems.push(label+": Title is required");if(!["zh","en"].includes(language))problems.push(label+": choose Language zh/en");if(name!=="About"&&!/^[a-z0-9][a-z0-9_-]{0,199}$/.test(slug))problems.push(label+": set a valid lowercase Slug");if(name==="Content"&&!["blog","product"].includes(type))problems.push(label+": choose ContentType blog/product");if(name==="Journey"&&!["album","vlog","anime-edit","travel-note"].includes(selected(page,"Type")))problems.push(label+": set a valid Type");if(name==="About"&&!["profile","timeline","highlight"].includes(type))problems.push(label+": set a valid SectionType");}
   const key=name==="About"?(published(page)&&type==="profile"?language:null):slug&&language?(name==="Content"?type+":"+language+":"+slug:language+":"+slug):null;
   if(key){if(keySets[name].has(key))problems.push(name+": duplicate key "+key);keySets[name].add(key);}
   if(name==="Journey"&&published(page)){const url=page.properties?.CoverImageUrl?.url;if(url&&(!validUrl(url)||!ossUrl(url)&&(!positive(page.properties?.CoverWidth?.number)||!positive(page.properties?.CoverHeight?.number))))problems.push(label+": non-OSS cover needs a valid URL and CoverWidth/CoverHeight");}
 }}
 for(const page of rows.JourneyPhoto||[]){if(!published(page))continue;const label="JourneyPhoto record "+page.id,url=page.properties?.ImageUrl?.url,relations=page.properties?.Journey?.relation||[];
   if(!validUrl(url))problems.push(label+": valid public ImageUrl is required");
   if(!relations.some(x=>journeyIds.has(x.id)))problems.push(label+": link at least one published Journey record");
   if(!ossUrl(url)&&(!positive(page.properties?.ImageWidth?.number)||!positive(page.properties?.ImageHeight?.number)))problems.push(label+": non-OSS image needs ImageWidth and ImageHeight");
   if(!text(page,"Alt"))problems.push(label+": describe the image in Alt");
 }
 return problems;
}
export async function main(argv=process.argv.slice(2)){
 loadEnvironment();const args=parseOptions(argv,{offline:true,"schema-only":true,manifest:"value",help:true});if(args.help){console.log("check [--offline] [--schema-only] [--manifest <path>]\nReads configuration, schema, relations and published data. Never writes Notion.");return;}
 if(args.offline){console.log(JSON.stringify({mode:"offline",schemaVersion:CMS_SCHEMA_VERSION,notionApiVersion:NOTION_API_VERSION,fields:Object.fromEntries(Object.entries(schemaDefinitions()).map(([name,props])=>[name,Object.fromEntries(Object.entries(props).map(([key,definition])=>[key,Object.keys(definition)[0]]))]))},null,2));return;}
 if(process.env.NOTION_CMS_PARENT_PAGE_ID && !args.manifest){
   const { resolveParentSources } = await import("./setup.mjs");
   Object.assign(process.env, await resolveParentSources(await getClient(),process.env));
 }
 const manifest=await readManifest(args.manifest?path.resolve(args.manifest):undefined),ids=configuredSources(process.env,manifest),notion=await getClient(),sources=await readSources(notion,ids),issues=validateSources(sources,ids);
 if(!issues.length&&!args["schema-only"]){const rows={};for(const name of Object.keys(SOURCE_ENV))rows[name]=await collectPages(cursor=>notion.dataSources.query({data_source_id:ids[name],page_size:100,start_cursor:cursor}));issues.push(...dataProblems(rows));console.table(Object.entries(rows).map(([name,pages])=>({database:name,records:pages.length,published:pages.filter(published).length})));}
 if(issues.length)throw new Error(issues.join("\n"));console.log("Notion configuration, schema and relations passed"+(args["schema-only"]?" (data checks skipped).":"; published data passed."));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)main().catch(error=>{console.error(friendlyFailure(error));process.exitCode=1;});
