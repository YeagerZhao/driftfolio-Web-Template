# Deploy and maintain the site

Deploy to your own Vercel project or a Node.js hosting environment. The basic design remains one Next.js application.

## Prepare a deployment

Run local checks and a build first. Demo mode needs no CMS. In Notion mode, configure and authorize all four data sources; unused sources may remain empty.

### Set the site address

Vercel uses the production project domain. Set NEXT_PUBLIC_SITE_URL explicitly when self-hosting.

### Keep credentials private

Notion tokens and refresh secrets stay on the server. OSS upload keys stay on the publishing workstation. After changing environment variables, create a new deployment according to your platform’s rules.

## Three kinds of updates

| Update | Suggested action |
| --- | --- |
| Body and properties | Edit in Notion, then wait for or trigger revalidation |
| Styles and code | Check, build and deploy a version |
| CMS properties | Check compatibility and follow a versioned migration |

### Preserve a recovery path

Rolling back code does not roll back content. Publishing snapshots and receipts are local files. Manage their retention yourself and keep sensitive records out of version control.

## Maintain your version

Keep a clear boundary between shared content code and your own visual changes. Read release notes before upgrading, then check compatible configuration, contract and CMS schema versions.

### Minimum checks

- The homepage and five sections are reachable.
- Languages, missing translations, empty sources and failures behave correctly.
- Article outlines, gallery pagination and the viewer work.
- Metadata and sitemap links use your own domain.

## Remove the examples

Once your own content works, remove these articles, the example project and geometric gallery. Keep example records clearly distinguishable from real CMS content.
