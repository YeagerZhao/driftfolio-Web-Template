# Driftfolio Web Template

[Preview the Notion template](https://yeagerzhao.notion.site/driftfolio-cms) · [中文说明](README.md) · [MIT](LICENSE)

Publish a bilingual personal site with writing, projects, a monthly gallery and an About page. Coastline is the default theme.

![Coastline](docs/media/coast.png)

- [Deploy a demo without credentials](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FYeagerZhao%2Fdriftfolio-Web-Template)
- [Deploy with your own Notion copy](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FYeagerZhao%2Fdriftfolio-Web-Template&env=CONTENT_SOURCE,NOTION_API_KEY,NOTION_CMS_PARENT_PAGE_ID&envDefaults=%7B%22CONTENT_SOURCE%22%3A%22notion%22%7D&envLink=https%3A%2F%2Fgithub.com%2FYeagerZhao%2Fdriftfolio-Web-Template%2Fblob%2Fmain%2Fdocs%2Fdeployment.md)

## Connect Notion

Use the top-right Duplicate button on the [driftfolio-cms preview](https://yeagerzhao.notion.site/driftfolio-cms) to copy the entire page into your own workspace. Check that JourneyPhoto links to the Journey database in your copy. Alternatively, generate a full copy with `npm run template:notion -- --apply`. Run this locally with a writable connection and a new blank parent in `.env.local`. Use the newly printed child page URL for deployment. Keep Content, Journey, JourneyPhoto and About directly under one page. Grant a read-only internal connection access to that page. Keep your copy private.

Choose the Notion deployment link, create a Git repository and set these values in Vercel.

| Variable | Value |
| --- | --- |
| `CONTENT_SOURCE` | `notion` |
| `NOTION_API_KEY` | Your connection secret, server-side only |
| `NOTION_CMS_PARENT_PAGE_ID` | The link to your own parent page or its ID |

Deploy. The build discovers and validates the four data sources and album relation. Vercel provides the production domain. When self-hosting, set `NEXT_PUBLIC_SITE_URL` explicitly. Publish an article by selecting Published in your own Content database.

## Local preview

Use Node.js 24. Run `npm ci` and `npm run dev`, then visit [the English homepage](http://localhost:3000/en). By default, the site reads editable examples under `examples/demo`. To use your CMS locally, copy `.env.example` to `.env.local`, configure the three variables and run `npm run check:notion`.

Edit the homepage in `src/config/site.ts`, typography and colors in `src/ui/tokens.css`, and the illustrated theme in `src/ui/styles/coast.css`. Replace `public/coast.svg` to change the landscape.

The code, original illustrations and sample text are MIT licensed. [Fonts and dependencies](THIRD_PARTY_NOTICES.md) retain their own licenses.
