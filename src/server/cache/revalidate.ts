import { revalidatePath, revalidateTag } from "next/cache";
import { cacheTagsForDomains, DEFAULT_REVALIDATE_PATHS } from "./tags";
import { getRelatedRevalidatePaths, getRevalidateDomains } from "./scope";

export function isSafeRevalidatePath(path: unknown): path is string {
  return (
    typeof path === "string" &&
    path.startsWith("/") &&
    !path.startsWith("//") &&
    !path.includes("://") &&
    !/[\x00-\x1f\x7f?#\\]/.test(path) &&
    !path.split("/").some((part) => part === "." || part === "..") &&
    path.length <= 200
  );
}

export function getRevalidatePaths(body: unknown): string[] {
  if (!body || typeof body !== "object") return [...DEFAULT_REVALIDATE_PATHS];

  const path = (body as { path?: unknown }).path;
  const paths = (body as { paths?: unknown }).paths;

  if ("path" in body) return isSafeRevalidatePath(path) ? [path] : [];
  if ("paths" in body) return Array.isArray(paths) ? [...new Set(paths.filter(isSafeRevalidatePath))].slice(0, 20) : [];

  return [...DEFAULT_REVALIDATE_PATHS];
}

export function revalidateSiteContent(paths: string[]) {
  // Compute domains before adding homepage paths, which otherwise mean all domains.
  const tags = cacheTagsForDomains(getRevalidateDomains(paths));
  tags.forEach((tag) => revalidateTag(tag));
  for (const path of getRelatedRevalidatePaths(paths)) revalidatePath(path);

  return tags;
}

