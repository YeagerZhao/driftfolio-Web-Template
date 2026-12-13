import "server-only";
import { getContentSource } from "@/server/content/source";
export const NOTION_API_VERSION = "2025-09-03";
export const NOTION_SOURCE_ENV = ["NOTION_CONTENT_DATABASE_ID", "NOTION_JOURNEY_DATABASE_ID", "NOTION_JOURNEY_PHOTO_DATABASE_ID", "NOTION_ABOUT_DATABASE_ID"] as const;
const resolved: Record<string, string> = JSON.parse(process.env.NOTION_RESOLVED_SOURCES || "{}");
export const sourceId = (name: typeof NOTION_SOURCE_ENV[number]) => process.env[name]?.trim() || resolved[name] || null;
export function isNotionConfigured(): boolean {
  if(getContentSource() === "demo") return false;
  const missing: string[] = NOTION_SOURCE_ENV.filter(name => !sourceId(name));
  if (!process.env.NOTION_API_KEY?.trim()) missing.push("NOTION_API_KEY");
  if(missing.length) throw new Error("Missing Notion configuration: " + missing.join(", "));
  return true;
}
export const getContentDatabaseId = () => sourceId("NOTION_CONTENT_DATABASE_ID");
export const getJourneyDatabaseId = () => sourceId("NOTION_JOURNEY_DATABASE_ID");
export const getJourneyPhotoDatabaseId = () => sourceId("NOTION_JOURNEY_PHOTO_DATABASE_ID");
export const getAboutDatabaseId = () => sourceId("NOTION_ABOUT_DATABASE_ID");
