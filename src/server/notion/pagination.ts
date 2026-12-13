export type PaginatedResult<T> = {
  results: T[];
  has_more?: boolean;
  next_cursor?: string | null;
};

/** Collect every page; never silently truncate a list or loop on a bad cursor. */
export async function collectNotionPages<T>(
  fetchPage: (cursor?: string) => Promise<PaginatedResult<T>>
): Promise<{ results: T[] }> {
  const results: T[] = [];
  const seen = new Set<string>();
  let cursor: string | undefined;
  do {
    const page = await fetchPage(cursor);
    results.push(...page.results);
    if (!page.has_more) return { results };
    if (!page.next_cursor || seen.has(page.next_cursor)) {
      throw new Error("Notion pagination returned a missing or repeated cursor");
    }
    seen.add(page.next_cursor);
    cursor = page.next_cursor;
  } while (cursor);
  return { results };
}
