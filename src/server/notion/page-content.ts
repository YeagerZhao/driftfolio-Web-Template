import { notionCacheScope } from "./cache-key";
import { unstable_cache } from "next/cache";
import { CACHE_TAGS, NEXT_REVALIDATE_SECONDS } from "@/server/cache";
import { officialClient, withNotionRequestLimit } from "./client";
import { collectNotionPages } from "./pagination";

export type NotionAnnotations = {
  bold?: boolean;
  italic?: boolean;
  strikethrough?: boolean;
  underline?: boolean;
  code?: boolean;
  color?: string;
};

export type NotionRichTextItem = {
  plain_text?: string;
  href?: string | null;
  annotations?: NotionAnnotations;
};

export type NotionRichText = NotionRichTextItem[];

export type NotionContentBlock = {
  id: string;
  type: string;
  has_children?: boolean;
  children?: NotionContentBlock[];
  paragraph?: { rich_text?: NotionRichText; color?: string };
  heading_1?: { rich_text?: NotionRichText; color?: string };
  heading_2?: { rich_text?: NotionRichText; color?: string };
  heading_3?: { rich_text?: NotionRichText; color?: string };
  bulleted_list_item?: { rich_text?: NotionRichText; color?: string };
  numbered_list_item?: { rich_text?: NotionRichText; color?: string };
  to_do?: { rich_text?: NotionRichText; checked?: boolean; color?: string };
  toggle?: { rich_text?: NotionRichText; color?: string };
  quote?: { rich_text?: NotionRichText; color?: string };
  callout?: {
    rich_text?: NotionRichText;
    icon?: {
      type?: "emoji" | "external" | "file";
      emoji?: string;
      external?: { url?: string };
      file?: { url?: string };
    };
    color?: string;
  };
  code?: { rich_text?: NotionRichText; language?: string; caption?: NotionRichText };
  image?: {
    type?: "file" | "external";
    file?: { url?: string };
    external?: { url?: string };
    caption?: NotionRichText;
  };
  file?: {
    type?: "file" | "external";
    name?: string;
    file?: { url?: string };
    external?: { url?: string };
    caption?: NotionRichText;
  };
  pdf?: {
    type?: "file" | "external";
    file?: { url?: string };
    external?: { url?: string };
    caption?: NotionRichText;
  };
  bookmark?: { url?: string; caption?: NotionRichText };
  embed?: { url?: string; caption?: NotionRichText };
  link_preview?: { url?: string };
  video?: {
    type?: "file" | "external";
    file?: { url?: string };
    external?: { url?: string };
    caption?: NotionRichText;
  };
  audio?: {
    type?: "file" | "external";
    file?: { url?: string };
    external?: { url?: string };
    caption?: NotionRichText;
  };
  table?: {
    table_width?: number;
    has_column_header?: boolean;
    has_row_header?: boolean;
  };
  table_row?: {
    cells?: NotionRichText[];
  };
  child_page?: { title?: string };
  child_database?: { title?: string };
  link_to_page?: Record<string, unknown>;
  table_of_contents?: { color?: string };
  breadcrumb?: Record<string, never>;
  column_list?: Record<string, never>;
  column?: Record<string, never>;
  synced_block?: { synced_from?: unknown };
  divider?: Record<string, never>;
  equation?: { expression?: string };
};

const MAX_RECURSION_DEPTH = 16;

type BlocksApi = {
  blocks: {
    children: {
      list: (params: {
        block_id: string;
        start_cursor?: string;
        page_size?: number;
      }) => Promise<{
        results: unknown[];
        has_more: boolean;
        next_cursor: string | null;
      }>;
    };
  };
};

async function fetchChildren(blockId: string): Promise<NotionContentBlock[]> {
  if (!officialClient) return [];

  const client = officialClient as unknown as BlocksApi;

  const response = await collectNotionPages((cursor) =>
    withNotionRequestLimit(() => client.blocks.children.list({
      block_id: blockId,
      start_cursor: cursor,
      page_size: 100,
    }))
  );
  return response.results as NotionContentBlock[];
}

async function hydrateChildren(
  blocks: NotionContentBlock[],
  depth: number,
  budget = { nodes: 0 }
): Promise<NotionContentBlock[]> {
  budget.nodes += blocks.length;
  if (budget.nodes > 10_000 || depth > MAX_RECURSION_DEPTH) {
    throw new Error("Notion document exceeds the supported node/depth budget");
  }

  return Promise.all(
    blocks.map(async (block) => {
      if (!block.has_children) return block;
      try {
        const children = await fetchChildren(block.id);
        const hydrated = await hydrateChildren(children, depth + 1, budget);
        return { ...block, children: hydrated };
      } catch (error) {
        console.error(`[notion] Failed to fetch children for block ${block.id}:`, error);
        throw error;
      }
    })
  );
}

async function getPageBlocksRaw(pageId: string, cacheKeyPrefix: string) {
  if (!officialClient) return [];


  try {
    const top = await fetchChildren(pageId);
    const hydrated = await hydrateChildren(top, 0);
    return hydrated;
  } catch (error) {
    console.error(
      `[notion] Failed to fetch page blocks (${cacheKeyPrefix}) for ${pageId}:`,
      error
    );
    throw error;
  }
}

export const getBlogPostBlocks = unstable_cache(
  async (pageId: string) => getPageBlocksRaw(pageId, "blog-content"),
  [notionCacheScope(), "notion-blog-blocks-v6"],
  {
    revalidate: NEXT_REVALIDATE_SECONDS,
    tags: [CACHE_TAGS.notion, CACHE_TAGS.blogContent],
  }
);

export const getProductBlocks = unstable_cache(
  async (pageId: string) => getPageBlocksRaw(pageId, "product-content"),
  [notionCacheScope(), "notion-product-blocks-v6"],
  {
    revalidate: NEXT_REVALIDATE_SECONDS,
    tags: [CACHE_TAGS.notion, CACHE_TAGS.productContent],
  }
);
