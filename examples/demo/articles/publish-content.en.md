# Publish and update content

The basic path is editing in Notion. It requires neither Codex nor OSS write credentials.

## Publish in Notion

Create a record, fill in its type, language, slug, title and summary, write the body, then enable Published. Disable it to remove the record from public website queries.

### Tags and translations

Blog tags come from published records. Chinese and English articles are separate records with the same slug within a content type. Language links point only to published translations.

### When updates appear

Queries are cached. Wait for revalidation after ordinary edits, or run an authenticated refresh from your own terminal. A successful refresh means invalidation was called; it does not update every open browser instantly.

## Optional Markdown workflow

Keep Markdown and a manifest locally, inspect a dry run, then use the publishing tool. Codex Skills can help prepare these files, but supported commands also work from a regular terminal.

```text
npm run publish:content -- --dir <content-directory> --dry-run
```

### Images

Native Notion body images use the existing reading path. Markdown may reference public image URLs. Uploading local images requires your own OSS configuration. The website runtime does not need OSS write keys.

### Replacing a body

Replacement saves a snapshot, appends new blocks, reads them back and then handles old blocks. Languages are published page by page, not as one transaction. Use per-page receipts when one language fails.

## Before publishing

- Check the title and slug.
- Write useful image alternative text.
- Review the article outline and paragraph order.
- Remove information that should not be public.
