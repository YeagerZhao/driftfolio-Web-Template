# How this content site works

This removable example explains the template and exercises article layout, headings and tables.

## Where content comes from

There are two explicit content sources. Demo mode reads example files in this repository. Notion mode reads four data sources you authorize. A Notion failure never silently switches to demo content.

### Everyday writing

Use Notion properties for titles, dates, tags and publication state. Write paragraphs, headings, images and tables in the page body. UI components do not need the raw Notion response.

### From content to a page

The server reads content, normalizes blocks into a document AST and validates the site contract. Server-rendered pages call that content layer directly.

## One application, clear responsibilities

| Layer | Responsibility |
| --- | --- |
| Routes | Addresses, metadata and HTTP entry points |
| Server | Notion queries, document normalization and caching |
| UI | Reading, search, outlines and gallery interactions |

### Two update paths

- Edit Notion content: wait for revalidation or run an authenticated refresh.
- Edit fonts, colors or components: commit and deploy code.
- Edit demo Markdown: rebuild the demo website.

> This is a starting interface. Replace every example and develop your own typography, colors and components.

## Next step

Read “Connect your own Notion”, or edit an article in examples/demo and preview the result.
