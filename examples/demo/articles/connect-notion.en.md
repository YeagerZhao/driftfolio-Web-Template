# Connect your own Notion

This guide introduces the CMS setup. The demo website needs no Notion credentials.

## Prepare four data sources

Content holds articles and projects. Journey holds albums and videos. JourneyPhoto holds images and their album relation. About holds an introduction and timeline. Unused sources may remain empty.

### Copy your page link

Duplicate the entire template. Keep all four databases directly inside your copy with their original names. Copy the parent page link for automatic discovery.

```text
CONTENT_SOURCE=notion
NOTION_API_KEY=<your-read-only-token>
NOTION_CMS_PARENT_PAGE_ID=<your-copy-url>
```

### Authorize a connection

Create your own Notion connection and grant it access to your CMS page. Keep the token in local environment configuration and deployment settings, never source code.

## Check fields and relations

Run the read-only checker first. Confirm property types and the Journey relation in JourneyPhoto. A matching database name is not enough to prove the setup is correct.

- About.Period is a date property and may contain a date range.
- Ordinary gallery images need a public URL, width, height and alternative text.
- Each content type, language and slug combination should be unique.

### Initialization is not migration

Setup creates missing structure. It should not silently delete content or change existing property types. Review diagnostics before planning a migration.

## Start with less content

Publish one article and leave the other sources empty. Check reading and images before adding projects and journeys.
