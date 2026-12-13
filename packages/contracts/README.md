# Content API contracts

The application now uses a single Next.js/Vercel deployment. These DTO/AST schemas are internal content contracts, not an independently deployed HTTP API. The source schema lives within this package and does not declare service paths. CMS normalization stays in the server-only content layer; the UI receives these models. Historical cross-service event types remain for compatibility and are not a running service.

The shared v1 DTOs, document AST and runtime validators have no runtime dependencies, React components, SDK imports or environment access.

Run `npm run generate --workspace=@notion-site/contracts` after editing `packages/contracts/schema/content.openapi.json`. This regenerates `src/types.ts` and `src/schemas.ts` together. Run the package build to emit the ESM package and declarations to `dist`; consumers import from `@notion-site/contracts`.

`parseContract(name, rawJson)` returns a typed value or throws `ContractValidationError` with field paths and reasons. `assertContract` narrows an existing value, and `isContract` returns a boolean. The validator implements this versioned contract's JSON Schema vocabulary, rather than a general schema compiler.

Document checks include all 22 node types, the global namespace of node/item/row ids and historical anchors, table widths, media kinds, signed-origin leakage and a complete TOC in heading order. Truncation is rejected. Limits are 8 MiB per model envelope, 20,000 document nodes and 32 document nesting levels; failures must not be cached as partial content.

`documentToc`, `nodeChildren`, `inlineText` and `assertDocumentIntegrity` provide shared semantic helpers. CMS normalization belongs to the server-only content adapter. Only headings exposed fragments in the old site; their fragments remain as heading `legacyAnchors` alongside independent public ids.

Run `npm run test --workspace=@notion-site/contracts` for AST integrity, invalid payload and actual reading HTML regressions. The renderer test substitutes only the Next image boundary with an image stub.
