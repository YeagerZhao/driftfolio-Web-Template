import assert from "node:assert/strict";
const raw=process.argv.find(x=>x.startsWith("--site="))?.slice(7);
if(!raw)throw Error("Usage: node scripts/verify-smoke.mjs --site=http://127.0.0.1:3109");
const site=new URL(raw);
if(!["127.0.0.1","localhost","[::1]"].includes(site.hostname))throw Error("This smoke check is restricted to the local demo server.");
const checked=[];
async function read(route){const response=await fetch(new URL(route,site),{signal:AbortSignal.timeout(10000)});assert.equal(response.status,200,route);checked.push(route);return response;}
for(const locale of ["zh","en"]){
 for(const route of ["","/blog","/product","/journey","/about"]){
  const html=await(await read("/"+locale+route)).text();assert.match(html,/<html[^>]*lang=/);assert.ok(!/content_unavailable|source_unavailable/.test(html));
 }
 const article=await(await read("/"+locale+"/blog/how-it-works")).text();assert.ok(article.includes('id="n_'));assert.ok(article.includes("canonical"));
 let cursor=null,all=[],first;
 do{
  const url="/api/content/journey-media?locale="+locale+"&limit=3"+(cursor?"&cursor="+cursor:"");
  const page=await(await read(url)).json();assert.equal(page.page.total,9);assert.equal(page.facets.navigation.length,3);
  assert.ok(page.items.every(item=>item.image?.url.startsWith("/demo/")));first??=page.items[0];all.push(...page.items.map(item=>item.mediaId));cursor=page.page.nextCursor;
 }while(cursor);
 assert.equal(new Set(all).size,9);
 const location=await(await read("/api/content/journey-media/"+first.mediaId+"?locale="+locale)).json();assert.equal(location.item.mediaId,first.mediaId);
}
const image=await read("/demo/study-01.svg");assert.match(image.headers.get("content-type"),/svg/);
await read("/sitemap.xml");await read("/robots.txt");
const unauthorized=await fetch(new URL("/api/revalidate",site),{method:"POST",body:"{}",headers:{"Content-Type":"application/json"}});assert.ok([401,503].includes(unauthorized.status));
console.log(JSON.stringify({ok:true,requests:checked.length,checked,refreshDenied:unauthorized.status},null,2));
