import "server-only";
import { Client } from "@notionhq/client";
import { isNotionConfigured, NOTION_API_VERSION } from "./config";
import type { DatabaseFilter } from "@/types/notion";
import { collectNotionPages, type PaginatedResult } from "./pagination";

export const officialClient = isNotionConfigured()
  ? new Client({
      auth: process.env.NOTION_API_KEY,
      notionVersion: NOTION_API_VERSION,
      timeoutMs: 20_000,
      // The query layer owns caching. Do not cache raw SDK HTTP responses too.
      fetch: (url, init) => fetch(url, { ...init, cache: "no-store" }),
    })
  : null;

const waiting: Array<() => void> = [];
let activeRequests = 0;

/** Limit recursive block requests before the SDK starts its timeout clock. */
export async function withNotionRequestLimit<T>(request: () => Promise<T>): Promise<T> {
  if (activeRequests >= 3) {
    await new Promise<void>((resolve) => waiting.push(resolve));
  } else {
    activeRequests += 1;
  }
  try {
    return await request();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else activeRequests -= 1;
  }
}

type QueryArgs = {
  database_id: string;
  filter?: DatabaseFilter;
  sorts?: Array<Record<string, unknown>>;
  page_size?: number;
  start_cursor?: string;
};

export async function queryNotionDatabase(args: QueryArgs) {
  if (!officialClient) {
    throw new Error("Notion client is not configured");
  }

  const client = officialClient as unknown as {
    databases?: {
      query?: (params: QueryArgs) => Promise<PaginatedResult<unknown>>;
    };
    dataSources?: {
      query?: (
        params: Omit<QueryArgs, "database_id"> & { data_source_id: string }
      ) => Promise<PaginatedResult<unknown>>;
    };
  };

  if (client.databases?.query) {
    return collectNotionPages((cursor) => withNotionRequestLimit(() =>
      client.databases!.query!({ ...args, page_size: 100, start_cursor: cursor })
    ));
  }

  if (client.dataSources?.query) {
    const { database_id, ...rest } = args;
    return collectNotionPages((cursor) => withNotionRequestLimit(() =>
      client.dataSources!.query!({ ...rest, data_source_id: database_id, page_size: 100, start_cursor: cursor })
    ));
  }

  throw new Error("Installed Notion SDK does not support database/data source queries");
}
