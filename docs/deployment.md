# Deployment and Desk onboarding

HaloPress runs in local Nuxt development, on a production Node server, or on
Cloudflare Workers. The Desk setup checklist adapts to the runtime that is
actually serving the request.

| Runtime | Setup checklist | Media processing |
| --- | --- | --- |
| Local development | Schema, content, Site activation, Google OAuth (4 tasks) | IPX; no domain or Cloudflare Images task |
| Node production | Schema, content, Site activation, public site URL, Google OAuth (5 tasks) | IPX; no Cloudflare Images task |
| Cloudflare Workers | Schema, content, Site activation, custom domain, Image Transformations, Google OAuth (6 tasks) | Cloudflare Images with raw-asset fallback |

Nuxt development mode selects local setup, including when the Cloudflare Nitro
preset supplies emulated Worker context to the dev server. Outside development,
the server selects Cloudflare only when the Worker runtime supplies Cloudflare
request context; a production request without that context selects Node. A
request `Host` can report whether the already-selected Node or Cloudflare domain
recommendation is complete, but it cannot enable Cloudflare links, probes, or
capabilities.

## Local development

Run the standard development server:

```bash
pnpm dev
```

With this repository's Cloudflare Nitro preset, `pnpm dev` supplies local D1 and
R2 emulation. Development with no Cloudflare bindings instead uses
`.data/halopress.sqlite` and `.data/r2/`. In either case, Nuxt development uses
the local onboarding checklist and the IPX image provider. A custom domain and
Cloudflare Image Transformations are not local setup requirements, so neither
appears in the Desk checklist or blocks its completion.

## Node production

HaloPress supports Node `^22.22.3 || ^24.15.0 || >=26.0.0`. Node 22's built-in
`node:sqlite` API is still marked active development, so upgrades outside those
ranges are not assumed compatible. Apply the existing migrations before
starting the generated entry point:

```bash
pnpm exec nuxt build --preset node-server
pnpm db:migrate
NODE_ENV=production HOST=0.0.0.0 PORT=3000 node .output/server/index.mjs
```

Set a strong `NUXT_AUTH_SECRET`, the public authentication origin, and the
canonical site origin in the runtime environment. The auth origin includes
`/api/auth`; the canonical origin is origin-only:

```bash
export NUXT_AUTH_SECRET="replace-with-a-strong-random-secret"
export NUXT_AUTH_ORIGIN="https://cms.example.com/api/auth"
export NUXT_CANONICAL_ORIGIN="https://cms.example.com"
```

Put TLS and any public routing in front of the Node process with the hosting
platform or a reverse proxy. The proxy must overwrite `Host`, forwarded host,
and forwarded protocol with the canonical external authority instead of passing
caller-supplied values. Production Node delivery fails closed without
`NUXT_CANONICAL_ORIGIN`; mismatched requests cannot influence absolute API,
asset, or stylesheet URLs. A provider-assigned hostname and a custom domain are both valid public
origins; loopback, private-address, single-label, and
internal-only hosts remain incomplete in the advisory Desk checklist.

The same authority qualifies `GET /api/delivery/site-theme` and every Theme digest
stylesheet URL. Theme CSS bytes remain origin-independent and are retained in the
persistent settings database under their SHA-256 digest; do not store or rewrite a
deployment hostname in Theme data. The source-controlled v1 default is available
during pre-install missing-table requests, but legacy-derived and customized
artifacts must be durably snapshotted before their URLs are advertised.

Node uses the same SQLite connection and filesystem asset adapters as local
development. Mount persistent storage for `.data/halopress.sqlite`, its `-wal`
and `-shm` companions, and `.data/r2/`. SQLite uses WAL, foreign keys, and a
5-second busy timeout. Keep the database and WAL on one local filesystem.
There is no analyzer thread, polling process, or second search database.

## Cloudflare production

Cloudflare deployments continue to use D1, R2, and the Worker deployment flow in
the [README](../README.md#cloudflare-deployment-details). The Desk keeps both
Cloudflare-specific recommendations:

- Add a [Workers custom domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/).
  A `workers.dev` or `pages.dev` platform hostname leaves this recommendation
  open; a custom hostname completes it.
- Enable [Image Transformations](https://developers.cloudflare.com/images/optimization/transformations/overview/).
  HaloPress completes this recommendation only after a live image request returns
  transformed WebP output with Cloudflare resize evidence.

Cloudflare-looking request hostnames do not activate these recommendations on
Node or local runtimes. Worker request context—not a caller-controlled header—is
the platform authority. `NUXT_CANONICAL_ORIGIN` is optional on Cloudflare when
the platform Request URL is the intended public origin; configure it to require
a specific custom domain and reject alternate workers.dev authority.

## Checklist completion and dismissal

Schema creation, content publication, Site activation, and Google OAuth status
keep the same completion rules in every runtime. Site activation links to the
existing Site General control and is complete only while the persisted Site mode
is enabled. Platform-specific Domain and Image Transformations items count only
when they apply. The progress maximum and completed count therefore vary with the
runtime, and the widget automatically hides after every applicable item is
complete.

Dismissal remains browser-local through the versioned Desk onboarding cookie.
The Site activation requirement advances that version so browsers that dismissed
the previous checklist receive the new guidance once. Dismissing the current
widget prevents its initial status request in that browser; it does not mark
server-side setup tasks complete or change another browser's checklist.

## Upgrading from morphological search

Back up D1 and R2 as usual. Content, immutable schema versions, publication
revisions, and migration history remain unchanged; the old `full_text_*` tables
are retained but unused. No data reset or search reindex is required.

The default Wrangler config now points directly at Nitro's Worker entry. Its
`exports.AnalyzerDurableObject` deletion tombstone retires only the old analyzer
cache namespace when a deployment is explicitly performed. A fresh installation
creates no Durable Object. Deletion of that namespace is permanent; its cache is
not article storage. Follow Cloudflare's [class lifecycle documentation](https://developers.cloudflare.com/durable-objects/reference/durable-objects-migrations/).

If an existing search Queue still targets this Worker or a historical auxiliary
search Worker, remove that old consumer through the Cloudflare dashboard before
upgrading. Remove the old search cron and auxiliary Worker after verifying the
new installation. The deployment script does not delete Workers or Queues in
your account. Custom Wrangler configs must use the same Nitro entry, remove old
search bindings/triggers/rules, and explicitly retire the analyzer class. Keep
D1/R2 identities and environment bindings intact.

The keyword endpoint now requires contract version 2 with a plain `query`.
Morphological tokens, analyzer capabilities, ranking, and search-index operations
are removed. See [search](search.md) for the replacement contract.
