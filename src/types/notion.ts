import type { QueryDataSourceParameters } from "@notionhq/client/build/src/api-endpoints";

export type DatabaseFilter = NonNullable<QueryDataSourceParameters["filter"]>;
export type DatabaseFilterItem = Extract<DatabaseFilter, { and: unknown[] }>["and"][number];
