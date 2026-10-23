# HaloPress core publishing refactor

## Product contract

HaloPress is a Cloudflare-first, schema-driven headless CMS with an optional,
lightweight SSR website. Its three responsibilities are:

1. Author schemas and publish immutable, numbered versions.
2. Store articles as structured JSON; save drafts separately from published
   revisions and publish explicitly.
3. Deliver published data through APIs and a small SSR website in the same Worker.

The existing schema compiler, permissions, revision conflict checks, immutable
publication snapshots, asset storage, and safe document renderer already serve
these responsibilities. Keep them. Do not replace them with another framework,
introduce a second CMS, or reset existing content/migration history.

## Changes, in implementation order

- [ ] **Schema and article version contract.** Existing articles continue using
  their stored schema version for editing and publishing. New articles use the
  active version. Schema publication does not silently upgrade articles. Desk
  renders the exact schema supplied with the article. Explicit migrations remain
  deliberate operations, rather than a side effect of saving an article.
- [ ] **Synchronous publishing.** Remove the Korean morphological search system:
  analyzer model/Wasm, browser tokenizer, Worker Thread, Queue, Durable Object,
  poller, job leases, activation probes, and post-publication background jobs.
  Keep transactional draft/published listing and typed-field projections. Basic
  keyword search reads published listing text directly; it needs no service or
  eventual index. Preserve access checks, bounded requests, and stable pagination.
- [ ] **Cloudflare baseline.** Build and deploy the Nitro Worker with D1 and R2.
  Keep existing auth-secret provisioning, migrations-before-deploy, config/env
  forwarding, and read-only dry runs. Remove search-specific provisioning and
  deployment gates. Do not deploy or delete remote resources in this task.
- [ ] **Lightweight SSR.** Simplify the public website's ordinary content routes
  and remove redundant permission/schema requests and client schema compilation.
  Render validated JSON through code-owned components. Do not make public SSR
  wait on a search analyzer or editor runtime. Simplify the default homepage to
  published collections/content, rather than product marketing and assumed
  curation fields.
- [ ] **Verification and documentation.** Test schema v1/v2 article preservation,
  draft/publication isolation, access-filtered keyword results, pagination, and
  deployment. Run all remaining tests, lint, typecheck, a production build, and
  built SSR checks; document supported behavior and removed capabilities.

## Boundaries

Existing data and immutable schema/publication versions are preserved. Legacy
search tables can remain unused so upgrades do not require a destructive reset.
Historical migrations are append-only. Persisted Layout/Theme/Menu resources
retain their existing safe API contracts; this refactor does not turn database
strings into component selectors or conflate them with Nuxt layouts.

Standalone document HTML remains an API export format. Public pages render JSON
through the native renderer. Authentication, media, and private preview remain
available. Advanced morphological ranking and search-index operations are
removed from the product, not hidden behind another deployment mode.

## Done means

A fresh installation can create/publish a schema, save/publish an article, and
serve its collection and detail through SSR and headless APIs using only Worker,
D1, and R2. Publishing a new schema version or saving a new draft cannot change
the last published article. Existing installations can upgrade without losing
content. Validation must use real SQLite and built runtime output where possible.
Local verification and Cloudflare deployment are separate facts.
