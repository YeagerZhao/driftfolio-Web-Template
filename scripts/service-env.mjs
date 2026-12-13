import fs from "node:fs";
import path from "node:path";
export const root=path.resolve(import.meta.dirname,"..");
export function loadServices() {
  // The single Next.js deployment reads CMS data on the server. Hosting-provided
  // variables take precedence; local publishing/deployment secrets stay out of Next.
  for(const file of [".env.local",".env"]){const p=path.join(root,file);if(fs.existsSync(p))process.loadEnvFile(p);}
  for(const name of Object.keys(process.env)) {
    if(/^(ALI_OSS_|ALIYUN_|CONTENT_API_)/.test(name)||["GITHUB_TOKEN","GH_TOKEN","VERCEL_TOKEN","VERCEL_DEPLOY_HOOK_URL"].includes(name))process.env[name]="";
  }
}
