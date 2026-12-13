import "server-only";
export type ContentSource = "demo" | "notion";
export function getContentSource(): ContentSource {
  const source = process.env.CONTENT_SOURCE || "demo";
  if(source !== "demo" && source !== "notion") throw new Error("CONTENT_SOURCE must be demo or notion");
  return source;
}
export const isDemo = () => getContentSource() === "demo";
