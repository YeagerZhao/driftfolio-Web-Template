import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
const copy = {
  zh: {home: ["", ""], blog: ["文章", "记录知识、经验和想法。"], product: ["项目", "展示已经完成和正在推进的工作。"], journey: ["旅程", "按月份浏览照片、视频与记录。"], about: ["关于", "个人介绍、经历和其他记录。"]},
  en: {home: ["", ""], blog: ["Writing", "Notes, guides and ideas."], product: ["Projects", "Things built and work in progress."], journey: ["Journey", "Photos, videos and notes, grouped by month."], about: ["About", "An introduction, experience and selected notes."]},
};
export function pageMetadata(section: keyof typeof copy.zh, locale: string): Metadata {
  const lang = locale === "en" ? "en" : "zh", suffix = section === "home" ? "" : "/" + section;
  const [title, description] = copy[lang][section];
  const url = siteConfig.url + "/" + lang + suffix;
  return { title: section === "home" ? { absolute: siteConfig.name } : title, description: description || siteConfig.description[lang], alternates: { canonical: url, languages: { zh: siteConfig.url + "/zh" + suffix, en: siteConfig.url + "/en" + suffix } }, openGraph: { title: title || siteConfig.name, description: description || siteConfig.description[lang], url, type: "website", locale: lang === "zh" ? "zh_CN" : "en_US" } };
}
