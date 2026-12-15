# Standalone authored-document delivery

Tiptap JSON is the canonical document stored in each revision.

- Headless clients can use JSON, safe HTML fragments, or both. Pass `rendering=0` for JSON alone.
- The built-in site serves complete HTML for published pages and content details. Nitro resolves the public path, the published revision and its schema version, then composes the document with layout, theme, navigation and SEO. The response includes no Nuxt payload or executable scripts.
- Desk and private previews use Vue to display working revisions. Search, collections and the home page retain interactive Nuxt routes. Links from these routes to published documents use browser navigation.

## Version 2 API envelope

`GET /api/delivery/page/:id` preserves raw `content` and includes a server-generated `rendering` projection by default:

```json
{
  "id": "welcome",
  "content": { "type": "doc", "content": [] },
  "rendering": {
    "contractVersion": 2,
    "html": "<article class=\"halo-content halo-page\" data-halo-contract-version=\"2\">…</article>",
    "stylesheets": [
      "https://site.example/_halo/content/v2/STYLESHEET_SHA256.css"
    ],
    "outline": []
  }
}
```

Public `GET /api/content/:schemaKey/:id` responses retain structured `content` and include the same v2 contract with a `fields` map for every rich-text field owned by the exact returned Schema version. Authenticated preview endpoints expose the projection only after authorization and remain `private, no-store` and `noindex`.

The v2 HTML is a fragment, not a complete document. It contains semantic elements, fixed `halo-*` classes, allowlisted `data-halo-*` values, and renderer-owned SVG geometry. Author-provided HTML, classes, styles, IDs, event handlers, scripts, component names, and runtime selectors are never copied into the output.

The fragment and stylesheet do not contain a color-mode selector, `color-scheme`, a document background, or a default foreground declaration. Ordinary text, headings, and lists inherit from the embedding consumer. Semantic blocks may retain explicit surfaces and contrast colors required by their finite block contract. Changing only a light/dark preference therefore cannot change serialized fragment bytes.

The plain-HTML consumer at [`examples/portable-content/index.html`](../examples/portable-content/index.html) demonstrates the contract. Configure its fixed trusted HaloPress origin, serve the file from any static origin, and enter a published Page ID.

## Site and preview rendering

`server/middleware/public-document.ts` resolves only public GET and HEAD requests. The route registry enforces anonymous visibility even for signed-in editors. `server/site/reader.ts` composes HTML on demand. Publishing does not require a rebuild or a separate snapshot store.

The reader uses the v2 serializer with the site's effective color mode. The API omits this option so a consumer can supply its own theme. `server/site/layout.ts` maps validated layout elements through a finite registry. Both HTML and Vue renderers use `shared/document-structure.ts` to constrain tables, cell spans and task lists. Published checkboxes are read-only.

## Preview renderer

Page and rich-text preview components normalize JSON through `shared/authored-document.ts` and render its finite node/mark union recursively in Vue. Stored strings never select components, imports, classes, slots, Nuxt UI payloads, or executable behavior. Legacy `pageBlock` nodes still resolve through the existing exhaustive Page-block registry and receive a code-owned wrapper anchor for TOC navigation.

The editor writes `callout`, `disclosure` and `columns` nodes in both rich-text fields and pages. A disclosure starts with an editable `disclosureTitle` and is delivered as native `details` and `summary`. Columns contain two to six `column` nodes. The number of children determines the full-width layout. At or below 35rem of available content width, `narrow` sets the columns per row, defaulting to one. A null value keeps the full layout. The public renderer uses the same flex rules as the editor and omits editing guides.

A `segment` renders a block-level `<segment>` element and a `card` renders an `<article>`. Both contain normal document nodes. A leading image spans the card width and follows its top corners. The default crop is square, with landscape (16:9) and original proportions available. An optional card `href` creates a native link across the card. Inline links and the optional final `cardActions` row keep their own destinations. The renderer derives inline styles from bounded pixel values, named theme colors, six-digit hex colors and a shadow toggle. Theme colors follow the site palette and color mode. A custom hex value stays fixed. Automatic foreground uses the background’s contrast color. No authored CSS is interpolated.

The older `pageHero` and `pageBlock` types are read-only delivery formats. New pages accept the editor schema and reject unfinished image uploads on publication.

Heading IDs are allocated from normalized text in deterministic document order. Stored IDs are ignored. Ordinary and structural-hero IDs are placed on their semantic headings; legacy Page blocks use the wrapper anchor. Structured fields include a stable field discriminator so headings from different fields cannot collide.

Malformed, retired, over-depth, cyclic, or oversized content produces a deterministic visible fallback. Raw JSON remains unchanged in the API response and stored revision.

## URLs, assets, and response identity

Absolute standalone URLs are derived at request time from the trusted canonical origin. Links allow safe HTTP(S), mail, telephone, and fragment destinations. Rich-text media must resolve to the delivery origin, while Page-block media and logos use the narrower `/assets/:id/raw` contract. Credentials, executable schemes, protocol-relative URLs, conflicting forwarding authority, and unchecked private paths are rejected.

The v2 stylesheet URL contains the SHA-256 of its exact bytes and is served append-only with immutable caching, a strong ETag, wildcard read-only CORS, `Cross-Origin-Resource-Policy: cross-origin`, and `nosniff`. Public JSON envelopes retain their existing strong ETag and origin-aware `Vary` behavior. Mutable assets retain revalidation semantics.

## Verification

Run `pnpm test` for document editing, validation, schema and publication contracts. Run `pnpm test:site-layout:built-ssr` to build a local Worker, provision isolated D1 data, publish a document and check that a subsequent draft stays private.

## Version 1 compatibility

The content-addressed v1 stylesheet, route, serializer bytes, outline allocation, malformed fallbacks, and legacy Page-block behavior remain immutable for existing consumers. New Page and Content API envelopes default to contract v2. Consumers should switch on `rendering.contractVersion`, load the advertised stylesheet list in order, and replace older links when an envelope advertises a new revision.

Version 1 combined a standalone document surface with Theme/color-mode presentation. Version 2 deliberately removes that coupling. Theme manifests and Theme stylesheets remain separate public resources, but v2 document fragments do not advertise or require them. A consumer may apply its own outer Theme without changing the fragment contract.
