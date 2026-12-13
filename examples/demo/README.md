# Editable demo content

The demo website reads `content.json` and the Markdown files in `articles/`. Edit these files, then rebuild or restart the application. They are local examples, not a fallback for a failed Notion connection. Set `CONTENT_SOURCE=notion` to use your own CMS.

The small demonstration Markdown reader supports paragraphs, level 1–3 headings, bullet/numbered lists, block quotes, fenced code, pipe tables and standalone images. It is not a general Markdown engine. Local image paths are restricted to `/demo/` assets.

`gallery.json` and `about.json` provide fictional gallery and profile records. The geometric SVG fixtures in `public/demo` were created for this template; they are not photographs or imported personal artwork. `load.mjs` is shared by the demo reader and Notion seed tool, so article text has one source.

Original example text and illustrations are included under the repository MIT license.

The reader resolves the examples directory from the runtime project root. Run npm commands from the project directory. Standalone output must include examples/demo through Next.js outputFileTracingIncludes; the generated standalone server uses its own directory as the runtime root. Importing the content facade in Notion mode does not read these demo files.
