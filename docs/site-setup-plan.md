# Site setup experience

## Goal

Build a useful public site by choosing a layout and adding existing CMS collections or pages to its navigation. Keep detailed customization available without making it a prerequisite.

## Current experience audit

Observed the running local Desk on 2026-10-23 at 1440 × 1000. Captures: `site-before-overview.png`, `site-before-general.png` in the task visualization folder.

- The Site landing page reports resource counts but offers no direct setup action. Users must understand Themes, Layouts, and Menus before starting.
- Creating a Layout and assigning it as the Site default are separate journeys. General settings shows the assignment before any Layout exists.
- Adding a normal Page or Collection menu link requires manually entering its internal ID/key alongside optional stable values, icons, and badges.
- General settings mixes identity, activation, default assignments, and legacy renderer settings. Disabled compatibility controls compete with useful actions.
- The homepage uses the built-in renderer even when content routes inherit a selected Layout.

## Implementation

1. Replace the resource-status landing page with a compact Site workspace: a layout/navigation toolbar above a full-width interactive preview. Remove redundant status cards, rounded section wrappers, and sequential step panels.
2. Reuse validated Layout presets, resource APIs, revision checks, and the global navigation menu. Selecting a starter creates and assigns it in one action; retries reuse the created resource. Never overwrite a customized Layout.
3. Add a compact navigation editor with searchable Collection/Page choices, editable labels and destinations, accessible ordering, removal, save/discard, unsaved-navigation protection, and an optional external URL. Preserve existing nested/dynamic items and link to their advanced editor.
4. Reduce primary Site navigation to Build, Appearance, and Settings. Keep Layout and Menu resource editors reachable through contextual customization links.
5. Put identity and branding first in Settings and collapse compatibility settings. Keep activation and existing repair controls available.
6. Render the homepage through the same validated Layout composition as content routes. Preserve the built-in fallback.
7. Show a private, same-origin live layout preview. Buttons at actual menu placements open that menu in a side panel. Validate preview selections, require an administrator, and accept editor messages only from the bound frame and known menu IDs. Public pages never show editing controls.
8. Hide automatic-link creation under Advanced. Explain it using recent stories and section pages, guide source/order/result preview, and collapse optional filters and decorations. Keep Page/Collection pickers friendly in the advanced editor too.

## Validation

- Validate preset reuse, typed menu destinations, preservation of advanced items, limits, and failure/retry paths.
- Run lint, typecheck, and relevant/full regression checks.
- Exercise real desktop/mobile flows: choose/apply a Layout, add a Collection and Page, rename/reorder/save, verify public SSR output and persistence after reload.
- Check loading/error states, keyboard labels, overflow, and console errors. Leave the local development server available for the user.

## Compact Desk hierarchy

The builder uses primary tabs, one action toolbar, and the site preview as the work area. Layout selection, applying a choice, customization, and navigation editing share the toolbar. Advanced resource management lives in More site tools. Appearance and Settings use headings and separators; navigation rows use list dividers and a selection marker rather than nested cards. Functional form controls, image drop targets, and the preview frame retain their own boundaries.

## Acceptance record (2026-10-23)

- Lint and Nuxt typecheck passed; 112 test files / 815 tests passed.
- Cloudflare-module production build and built Worker SSR smoke passed. Added acceptance checks cover Site-builder SSR, matching initial iframe state, private same-origin editing previews, invalid preset/resource selections, anonymous preview rejection, and Site-default inheritance on the homepage and search.
- Exercised the local browser at 1440 × 1000 and 390 × 844: starter selection and preview, create/apply, Collection and Page picking, labels, destinations, reorder, removal, save/reload, and unsaved-change protection. Menu buttons at real layout placements open the correct editor. Automatic recent-story preview resolved published content; that test draft was discarded.
- Checked compact navigation and form controls, mobile overflow, and clean navigation after correcting the initial SSR child-emission mismatch.
- Local demo retains Classic with Home and Article navigation. Existing pages and content were preserved. No schema migration or remote deployment was performed.

## UI principle

Layout carries the explanation: one clear title or control label, related actions alongside their object, and hierarchy through alignment, spacing, and dividers. Avoid default subtitles, repeated instructions, decorative cards, and implementation labels. Keep errors, state changes, publication effects, and requested advanced help beside the affected control. This applies across Desk and the public interface; authored CMS content remains the author's decision.

- Applied to shared Desk headers, overview, Schema presentation and filters, Page and Layout inspectors, navigation editing, preferences, authentication and membership panels, and default public home/search/auth copy.
- Menu labels and destinations are directly editable on the same row. Automatic-list guidance is available in an explicit help disclosure. Errors, publication effects, recovery guidance, and accessible control names remain available.
- Lint, typecheck, 112 test files / 804 tests, Cloudflare production build, and built SSR smoke passed. Removed the eleven obsolete assertions that required redundant subtitles.
- Checked the real desktop interface and 390 px mobile navigation and Schema settings, including destination changes, discard, accessible headings, and page overflow. The local server remains available on port 3000.
