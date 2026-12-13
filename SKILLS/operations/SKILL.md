---
name: notion-site-operations
description: Inspect or initialize the user's Notion CMS and refresh a single Next.js site.
---

# Operate your content site

Use tools/notion/schema.mjs as the schema authority. Read-only commands are npm run check:notion and npm run setup:notion -- --plan. Initialization and seeding require an explicit --apply; use them only for the CMS the user intended to modify. Never print tokens.

The default seed plan is offline and new examples are drafts. Existing records remain untouched. Gallery seed needs the user's own --site origin or --skip-gallery. After duplication or initialization, verify all four data sources and JourneyPhoto.Journey relations.

For cache refresh use npm run revalidate:site -- --site <explicit origin> --paths <comma-separated paths>. Preserve receipts in .local/revalidate-events. A failure can resume with --resume <receipt>; do not re-upload content to retry cache invalidation.
