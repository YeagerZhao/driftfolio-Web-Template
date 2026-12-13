import {spawn} from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {root,loadServices} from "./service-env.mjs";
loadServices();
const args=process.argv.slice(2),command=args[0];
// Discover only inside the user's copy. This path has no Notion write calls.
if (["dev", "build"].includes(command) && process.env.CONTENT_SOURCE === "notion" && process.env.NOTION_CMS_PARENT_PAGE_ID) {
  const { resolveParentSources } = await import("../tools/notion/setup.mjs");
  const { getClient } = await import("../tools/notion/lib.mjs");
  const sources = await resolveParentSources(await getClient(), process.env);
  process.env.NOTION_RESOLVED_SOURCES = JSON.stringify(sources);
  console.log("Notion: verified four data sources and the album relation.");
}
const standalone=path.join(root,".next/standalone/server.js");
let entry="node_modules/next/dist/bin/next",parameters=args;
if(command==="start"&&fs.existsSync(standalone)){
  entry=standalone;parameters=[];
  const portIndex=args.findIndex(x=>x==="--port"||x==="-p");
  if(portIndex>=0)process.env.PORT=args[portIndex+1];
  process.env.HOSTNAME=process.env.WEB_HOST||"127.0.0.1";
}
const child=spawn(process.execPath,[entry,...parameters],{cwd:root,env:process.env,stdio:"inherit",windowsHide:true});
for(const signal of ["SIGINT","SIGTERM"])process.on(signal,()=>child.kill(signal));
child.on("exit",code=>{
  if(command==="build"&&code===0&&fs.existsSync(standalone)){
    fs.cpSync(path.join(root,".next/static"),path.join(root,".next/standalone/.next/static"),{recursive:true});
    fs.cpSync(path.join(root,"public"),path.join(root,".next/standalone/public"),{recursive:true});
  }
  process.exit(code??1);
});
