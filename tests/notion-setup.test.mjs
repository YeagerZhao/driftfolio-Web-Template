import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { schemaDefinitions,schemaProblems,NOTION_API_VERSION } from "../tools/notion/schema.mjs";
import { applySetup, resolveParentSources } from "../tools/notion/setup.mjs";
import { appendEnv,configuredSources,collectPages } from "../tools/notion/lib.mjs";
import { dataProblems } from "../tools/notion/check.mjs";
test("schema uses date ranges and explicit image dimensions",()=>{const s=schemaDefinitions("journey");assert.deepEqual(s.About.Period,{date:{}});assert.ok(s.JourneyPhoto.ImageWidth.number);assert.ok(s.JourneyPhoto.ImageHeight.number);assert.ok(s.JourneyPhoto.Alt.rich_text);assert.equal(s.JourneyPhoto.Journey.relation.data_source_id,"journey");assert.equal(NOTION_API_VERSION,"2025-09-03");const properties=Object.fromEntries(Object.entries(s.About).map(([name,def])=>[name,{type:Object.keys(def)[0],...def}]));properties.Period={type:"rich_text",rich_text:{}};assert.match(schemaProblems("About",properties).join(" "),/Period must be date/);});
test("setup resumes missing sources and running it twice creates no duplicates",async()=>{const calls=[],states=[];const notion={databases:{create:async input=>{const name=input.title[0].text.content;calls.push(input);return {id:"database-"+name,data_sources:[{id:"source-"+name}]};}}};const first=await applySetup({notion,parentId:"parent",save:state=>states.push(state)});assert.equal(calls.length,4);assert.equal(calls[2].initial_data_source.properties.Journey.relation.data_source_id,"source-Journey");await applySetup({notion,parentId:"parent",discovered:first});assert.equal(calls.length,4);assert.equal(Object.keys(states.at(-1).sources).length,4);});
test("setup persists progress before continuing after a failure",async()=>{let saved,created=0;const notion={databases:{create:async()=>{created++;if(created===2)throw Error("interrupted");return {id:"database",data_sources:[{id:"source"}]};}}};await assert.rejects(applySetup({notion,parentId:"parent",save:state=>{saved=state;}}),/interrupted/);assert.deepEqual(Object.keys(saved.sources),["Content"]);});
test("env writing preserves secrets, fills blanks and refuses conflicts",async()=>{const dir=await fs.mkdtemp(path.join(os.tmpdir(),"notion-env-")),file=path.join(dir,".env.local");try{await fs.writeFile(file,"NOTION_API_KEY=keep-local\nNOTION_CONTENT_DATABASE_ID=\n");await appendEnv(file,{NOTION_CONTENT_DATABASE_ID:"source-id",NOTION_JOURNEY_DATABASE_ID:"journey-id"});const value=await fs.readFile(file,"utf8");assert.match(value,/NOTION_API_KEY=keep-local/);assert.match(value,/NOTION_CONTENT_DATABASE_ID=source-id/);assert.equal(value.match(/NOTION_CONTENT_DATABASE_ID=/g).length,1);await assert.rejects(appendEnv(file,{NOTION_CONTENT_DATABASE_ID:"different"}),/Refusing to overwrite/);assert.equal(await fs.readFile(file,"utf8"),value);}finally{await fs.rm(dir,{recursive:true,force:true});}});
test("configuration mismatches fail instead of claiming another CMS",()=>{assert.throws(()=>configuredSources({NOTION_CONTENT_DATABASE_ID:"11111111111111111111111111111111"},{sources:{Content:{dataSourceId:"22222222222222222222222222222222"}}}),/conflicts/);});
test("pagination rejects repeated cursors",async()=>{await assert.rejects(collectPages(async()=>({results:[],has_more:true,next_cursor:"same"})),/Invalid Notion pagination/);});
test("published non-OSS photos need dimensions and a published parent",()=>{const rows={JourneyPhoto:[{id:"photo",properties:{Published:{checkbox:true},ImageUrl:{url:"https://example.org/image.jpg"},Journey:{relation:[{id:"unknown"}]},Alt:{rich_text:[{text:{content:"An example image"}}]}}}]};assert.match(dataProblems(rows).join(" "),/published Journey/);assert.match(dataProblems(rows).join(" "),/ImageWidth and ImageHeight/);});


import { seedExamples,writableBlock } from "../tools/notion/seed.mjs";
import { loadDemoContent,loadDemoGallery,loadDemoAbout } from "../examples/demo/load.mjs";
test("seed uses shared examples, preserves drafts and is repeat-safe",async()=>{
 const records=[],ids={Content:"content",Journey:"journey",JourneyPhoto:"photo",About:"about"};
 const matches=(page,filter)=>{if(filter.and)return filter.and.every(part=>matches(page,part));const property=page.properties[filter.property];if(filter.select)return property?.select?.name===filter.select.equals;const key=filter.title?"title":"rich_text",value=(property?.[key]||[]).map(x=>x.text?.content||"").join("");return value===filter[key].equals;};
 const notion={dataSources:{query:async({data_source_id,filter})=>({results:records.filter(page=>page.parent.data_source_id===data_source_id&&matches(page,filter)),has_more:false})},pages:{create:async input=>{const page={...input,id:"page-"+(records.length+1)};records.push(page);return page;}}};
 const input={notion,ids,content:loadDemoContent(),gallery:loadDemoGallery(),about:loadDemoAbout(),site:"https://example.com"};
 const first=await seedExamples(input);assert.equal(first.status,"complete");const size=records.length;assert.equal(size,33);assert.ok(records.every(page=>page.properties.Published.checkbox===false));assert.match(records.find(page=>page.parent.data_source_id==="photo").properties.ImageUrl.url,/^https:\/\/example\.com\/demo\//);
 const second=await seedExamples({...input,published:true});assert.equal(records.length,size);assert.ok(second.records.every(record=>record.status==="kept-existing"));assert.ok(records.every(page=>page.properties.Published.checkbox===false));
});
test("seed serializes blocks without read-only API fields",()=>{const source={id:"source",object:"block",type:"table",has_children:true,table:{table_width:1,has_column_header:false,has_row_header:false},children:[{id:"row",type:"table_row",table_row:{cells:[[{type:"text",text:{content:"cell"},plain_text:"cell",href:null}]]}}]};const result=writableBlock(source,"https://example.com");assert.equal(result.id,undefined);assert.equal(result.has_children,undefined);assert.equal(result.table.children[0].id,undefined);assert.equal(result.table.children[0].table_row.cells[0][0].plain_text,undefined);assert.equal(result.table.children[0].table_row.cells[0][0].text.content,"cell");});

test("deploy discovery refuses a parent with missing databases without creating anything",async()=>{
  const notion={blocks:{children:{list:async()=>({results:[],has_more:false})}}};
  await assert.rejects(resolveParentSources(notion,{NOTION_CMS_PARENT_PAGE_ID:"https://www.notion.so/Copy-11111111111111111111111111111111?pvs=4"}),/Missing Content/);
});

import { createTemplate, templateExamples } from "../tools/notion/template.mjs";
test("template creation rejects non-empty parents before writing",async()=>{
  const notion={blocks:{children:{list:async()=>({results:[{type:"child_database"}],has_more:false})}}};
  await assert.rejects(createTemplate(notion,"existing"),/new blank page/);
});
test("template photos use public exports with the original dimensions",async()=>{
  const {gallery}=templateExamples();
  for(const photo of gallery.photos){
    const url=new URL(photo.imageUrl);
    assert.equal(url.hostname,"raw.githubusercontent.com");
    const png=await fs.readFile(new URL("../docs/media/"+url.pathname.split("/").at(-1),import.meta.url));
    assert.equal(png.readUInt32BE(16),photo.width);
    assert.equal(png.readUInt32BE(20),photo.height);
  }
});
