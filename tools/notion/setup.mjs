#!/usr/bin/env node
import path from "node:path";
import { pathToFileURL } from "node:url";
import { CMS_SCHEMA_VERSION, NOTION_API_VERSION, SOURCE_ENV, schemaDefinitions, schemaProblems } from "./schema.mjs";
import { projectRoot,loadEnvironment,parseOptions,normalizeNotionId,getClient,collectPages,readManifest,atomicJson,configuredSources,appendEnv,friendlyFailure } from "./lib.mjs";
export async function discoverSources(notion,parentId,ids) {
  const result={};let childDatabases;
  for(const name of Object.keys(SOURCE_ENV)) {
    if(ids[name]) {const source=await notion.dataSources.retrieve({data_source_id:ids[name]});const databaseId=source.parent?.database_id;if(!databaseId)throw new Error(name+" is not a database data source");const database=await notion.databases.retrieve({database_id:databaseId});if(normalizeNotionId(database.parent?.page_id)!==parentId)throw new Error(name+" is outside the requested CMS parent page");result[name]={databaseId,dataSourceId:source.id,source};continue;}
    childDatabases ||= (await collectPages(cursor=>notion.blocks.children.list({block_id:parentId,page_size:100,start_cursor:cursor}))).filter(x=>x.type==="child_database");
    const candidates=childDatabases.filter(x=>x.child_database?.title===name);
    if(candidates.length>1)throw new Error("Multiple "+name+" databases found; configure the intended data source ID explicitly");
    if(candidates.length){const database=await notion.databases.retrieve({database_id:candidates[0].id});if(database.data_sources?.length!==1)throw new Error(name+" has multiple/no data sources; configure its data source ID explicitly");const source=await notion.dataSources.retrieve({data_source_id:database.data_sources[0].id});result[name]={databaseId:database.id,dataSourceId:source.id,source};}
  }
  for(const [name,item]of Object.entries(result)){const issues=schemaProblems(name,item.source.properties,result.Journey?.dataSourceId);if(issues.length)throw new Error(issues.join("\n")+"\nInitialization does not migrate existing fields; correct or migrate them separately.");}
  if(result.JourneyPhoto&&!result.Journey)throw new Error("JourneyPhoto exists without the target Journey database");
  return result;
}
export async function resolveParentSources(notion, env) {
  const parent = normalizeNotionId(env.NOTION_CMS_PARENT_PAGE_ID.trim());
  const found = await discoverSources(notion, parent, configuredSources(env, { sources: {} }));
  const resolved = {};
  for (const [name, key] of Object.entries(SOURCE_ENV)) {
    if (!found[name]) throw new Error("Missing " + name + " under your Notion copy. Check the parent link and Connection access.");
    resolved[key] = found[name].dataSourceId;
  }
  return resolved;
}

export async function applySetup({notion,parentId,discovered={},save=async()=>{}}) {
 const sources={...discovered};
 for(const name of Object.keys(SOURCE_ENV)) {
  if(!sources[name]) {const database=await notion.databases.create({parent:{type:"page_id",page_id:parentId},title:[{type:"text",text:{content:name}}],is_inline:false,initial_data_source:{properties:schemaDefinitions(sources.Journey?.dataSourceId)[name]}});if(database.data_sources?.length!==1)throw new Error("Created "+name+" but could not identify its data source; run setup again to inspect it");sources[name]={databaseId:database.id,dataSourceId:database.data_sources[0].id};}
  await save({schemaVersion:CMS_SCHEMA_VERSION,notionApiVersion:NOTION_API_VERSION,parentPageId:parentId,sources:Object.fromEntries(Object.entries(sources).map(([key,value])=>[key,{databaseId:value.databaseId,dataSourceId:value.dataSourceId}]))});
 }
 return sources;
}
export async function main(argv=process.argv.slice(2)) {
 loadEnvironment();const args=parseOptions(argv,{plan:true,apply:true,parent:"value",manifest:"value","write-env":true,help:true});if(args.help){console.log("setup [--plan | --apply] [--parent <page ID/URL>] [--manifest <path>] [--write-env]\nDefault is a read-only plan. --write-env requires --apply and only fills missing local values.");return;}
 if(args.plan&&args.apply)throw new Error("Choose --plan or --apply");if(args["write-env"]&&!args.apply)throw new Error("--write-env requires --apply");
 const manifestPath=path.resolve(args.manifest||path.join(projectRoot,".local/notion-setup.json")),manifest=await readManifest(manifestPath),ids=configuredSources(process.env,manifest),parent=args.parent||process.env.NOTION_CMS_PARENT_PAGE_ID||manifest.parentPageId;
 if(!args.apply&&!process.env.NOTION_API_KEY){console.log(JSON.stringify({mode:"plan",schemaVersion:CMS_SCHEMA_VERSION,notionApiVersion:NOTION_API_VERSION,databases:Object.keys(SOURCE_ENV),note:"No credentials: offline plan only. Configure your own token and CMS parent to discover existing databases."},null,2));return;}
 if(!parent)throw new Error("Provide --parent or NOTION_CMS_PARENT_PAGE_ID");const parentId=normalizeNotionId(parent);if(manifest.parentPageId&&normalizeNotionId(manifest.parentPageId)!==parentId)throw new Error("The manifest belongs to a different parent page");const notion=await getClient(),discovered=await discoverSources(notion,parentId,ids);
 console.table(Object.keys(SOURCE_ENV).map(name=>({database:name,action:discovered[name]?"reuse verified source":"create missing database"})));
 if(!args.apply){console.log("Read-only plan. Run --apply to create missing databases; no changes made.");return;}
 const sources=await applySetup({notion,parentId,discovered,save:state=>atomicJson(manifestPath,state)});
 const values=Object.fromEntries(Object.entries(SOURCE_ENV).map(([name,key])=>[key,sources[name].dataSourceId]));if(args["write-env"])await appendEnv(path.join(projectRoot,".env.local"),{NOTION_CMS_PARENT_PAGE_ID:process.env.NOTION_CMS_PARENT_PAGE_ID || parentId,...values});
 console.table(values);console.log("CMS initialized. Manifest: "+manifestPath+". Run npm run check:notion before deployment.");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)main().catch(error=>{console.error(friendlyFailure(error));process.exitCode=1;});
