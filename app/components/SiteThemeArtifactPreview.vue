<script setup lang="ts">
import { compileSiteThemeCss, type SiteTheme, type SiteThemeColorMode } from '~~/shared/site-theme'

const props = defineProps<{ theme: SiteTheme, mode: SiteThemeColorMode }>()

// Keep the public CSS (including its :root rules) isolated from Desk.
const documentHtml = computed(() => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><style>
${compileSiteThemeCss(props.theme)}
* { box-sizing: border-box; margin: 0 }
body { min-height: 100vh; padding: clamp(18px, 6vw, 36px); max-width: var(--halo-content-width); margin: auto }
header { display: flex; align-items: center; gap: .5em; font-weight: 700; font-family: var(--halo-font-family-heading) }
header i { width: 1em; height: 1em; background: var(--halo-primary); border-radius: var(--halo-radius-sm) }
header span { font-size: .8em; margin-left: auto; color: var(--halo-neutral); font-family: var(--halo-font-family-body); font-weight: 500 }
svg { display: block; width: 100%; border-radius: var(--halo-radius-lg); background: var(--halo-surface) }
h1 { font-size: 1.85em; letter-spacing: -.03em }
p { max-width: var(--halo-text-width) }
footer { display:flex; align-items:center; gap:var(--halo-space-inline); flex-wrap:wrap; font-size:.9em; font-weight:600 }
b { padding: .6em 1em; background: var(--halo-primary); color: var(--halo-primary-contrast); border-radius: var(--halo-radius-control) }
small { font-size: 1em; color: var(--halo-secondary) }
</style></head>
<body class="halo-content" data-halo-color-mode="${props.mode}">
<header><i></i>Field Notes<span>Travel journal</span></header>
<svg viewBox="0 0 520 208" aria-hidden="true">
  <rect width="520" height="208" fill="var(--halo-primary)" opacity=".16"/>
  <circle cx="365" cy="78" r="42" fill="var(--halo-background)"/>
  <path d="M0 111Q93 31 189 95T382 116T520 70V208H0Z" fill="var(--halo-secondary)" opacity=".45"/>
  <path d="M0 135Q104 170 238 114T520 139V208H0Z" fill="var(--halo-primary)" opacity=".76"/>
  <path d="M0 145Q112 89 250 158T520 136V208H0Z" fill="var(--halo-secondary)"/>
  <path d="M0 177Q108 221 284 166T520 170V208H0Z" fill="var(--halo-primary)"/>
</svg>
<h1>Along the coast</h1>
<p>The trail follows the cliffs to a quiet bay. At low tide, a path opens across the sand.</p>
<footer><b>Read the story</b><small>All stories →</small></footer>
</body></html>`)
</script>

<template>
  <iframe
    :srcdoc="documentHtml"
    sandbox=""
    title="Theme preview"
    class="h-[clamp(26rem,62vh,36rem)] w-full rounded-lg border border-default"
  />
</template>
