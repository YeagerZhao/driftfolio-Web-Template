---
name: publish-content
description: Prepare and optionally publish bilingual Markdown articles or projects into the user's own Notion CMS.
---

# Publish articles and projects

Use this skill only for the user's explicit content preparation or publication task. The website also supports direct editing in Notion.

1. Read the requested content directory and manifest. Never infer a production site, credential, source ID or asset permission from demonstration files.
2. Prepare manifest.json, draft.zh.md and draft.en.md. Published defaults to false; preserve the user's intended status. Use a stable slug, date, summary and configured blog tags. Do not write credentials into the manifest.
3. Run npm run publish:content -- --dir <directory> --dry-run. Review the mode, languages and local images. Dry-run makes no Notion writes or OSS uploads.
4. If publication was explicitly authorized, run the requested command with the user's own local configuration. Default mode creates new content only. --overwrite updates metadata only; --replace-content deliberately replaces the existing body. Do not choose replacement merely to bypass a duplicate warning.
5. Inspect .local/publication-jobs and snapshots. Report each language separately. Single-page restoration does not make bilingual publication atomic.
6. Refresh only the explicitly intended site with npm run revalidate:site -- --site <origin> --paths <paths>. Retry refresh using its receipt rather than republishing content.

Pure text and existing remote images need no OSS credentials. Relative local images and local covers use optional OSS upload. Photos and About remain directly editable in Notion; no bulk overwrite command is shipped for them.
