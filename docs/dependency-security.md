# Dependency security maintenance

## Verification

Run `pnpm install --frozen-lockfile`, `pnpm audit` and `pnpm audit --prod` after changing dependencies. Check the Nuxt build, type checker, lint, Vitest and built Worker suite together. The Worker test exercises signed-in requests, published routes and D1.

## Auth.js v4 compatibility bridge

- **Owners:** Sidebase and Auth.js.
- **Pinned graph:** `@sidebase/nuxt-auth@1.4.0` and `next-auth@4.24.15`.
- **Upstream status:** Sidebase still imports the framework-neutral `AuthHandler` from the private `next-auth/core` path and declares `next-auth ~4.21.1`. The compatibility break is tracked in [sidebase/nuxt-auth#514](https://github.com/sidebase/nuxt-auth/issues/514), and the supported migration away from this private v4 API remains open in [sidebase/nuxt-auth#673](https://github.com/sidebase/nuxt-auth/issues/673). The current implementation is visible in [Sidebase's v1.4.0 handler](https://github.com/sidebase/nuxt-auth/blob/v1.4.0/src/runtime/server/services/authjs/nuxtAuthHandler.ts).
- **Patch:** `patches/next-auth@4.24.15.patch` restores only the `./core` export that `next-auth@4.24.15` still ships as `core/index.js` and `core/index.d.ts`. No Auth.js runtime code is changed.
- **Peer rules:** The package-scoped pnpm overrides remove only `next-auth@4.24.15`'s unused `next`, `react`, and `react-dom` peers. HaloPress is a Nuxt application and reaches NextAuth through Sidebase's core handler, provider factories, and JWT helpers; it does not use the Next.js adapter or React client. pnpm documents both [package-scoped overrides and peer removal](https://pnpm.io/settings#overrides). The Sidebase-only `allowedVersions` entry records the tested patched v4 exception without weakening other peer checks.
- **Removal condition:** Remove the export patch and peer rules when Sidebase publishes a stable release that supports a patched NextAuth v4 export contract or completes its stable `@auth/core` migration. Re-run the auth, Nitro, and Cloudflare smoke tests before removing the exact version pins.

The private `next-auth/core` API is the residual compatibility risk. Exact versions, a patch checksum in the lockfile, dependency-contract tests, and build/runtime smoke tests prevent it from drifting silently.

## Residual transitive overrides

Keep overrides scoped to the owner that needs them. Remove each override once the owner resolves a current release without it and the checks above pass.

| Owner | Dependency | Compatibility check |
| --- | --- | --- |
| `@mapbox/node-pre-gyp` | `tar@8.1.8` | Package creation and extraction with Node 22 or later |
| `archiver-utils` | `glob@14.0.9` | Archive file selection |
| `readdir-glob@3` | `minimatch@11.0.13` | Directory filtering |
| `minimatch@5` | `brace-expansion@2.1.8` | Pattern expansion for the older directory reader |
| `@esbuild-kit/core-utils` | `esbuild@0.25.12` | Drizzle Kit loader |
| `next-auth@4.24.15` | `uuid@11.1.1` | Auth callbacks, JWT and session handling |

## Tiptap alignment

- **Owners:** Tiptap and Nuxt UI.
- **Rule:** All ordinary Tiptap packages are exact-aligned at `3.35.2`; `@tiptap/y-tiptap` follows its separate release line at `3.3.2`. Direct Nuxt UI editor peers are explicit so pnpm cannot auto-install an older peer cohort.
- **Reason:** Tiptap extensions share core and ProseMirror types at runtime. HaloPress previously documented a mixed-version editor failure in [PR #6](https://github.com/comfuture/halopress/pull/6), while Nuxt UI 4.13.2 declares Tiptap 3 peers in its [package manifest](https://github.com/nuxt/ui/blob/v4.13.2/package.json). Shared editor profiles are also tracked by [issue #25](https://github.com/comfuture/halopress/issues/25).
- **Removal condition:** Remove explicit peer packages or overrides only after Nuxt UI and every direct editor consumer resolve one cohort without them, then pass the dependency-contract test, server-side rich-text rendering test, typecheck, and production build.

## Server imports

Declare H3 1.15.11 directly to align endpoint imports with Nitro 2.14. A hoisted H3 2 dependency otherwise changes module resolution on a frozen install and breaks request handling in the test harness.

## Type checking

Keep TypeScript on 6.0.3 until the Vue toolchain supports TypeScript 7. The current Vue type checker loads the TypeScript compiler via `typescript/lib/tsc`. TypeScript 7.0.2 does not export this path. Check both `pnpm typecheck` and `pnpm lint` when upgrading.
