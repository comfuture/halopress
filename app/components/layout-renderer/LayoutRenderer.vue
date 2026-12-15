<script setup lang="ts">
import type { CSSProperties } from 'vue'
import type { LayoutRenderProjection, ResolvedLayoutElement } from '~~/shared/layout-rendering'
import { defineLayoutRendererRegistry, layoutGridStyle, layoutSpacerFlex, resolveLayoutRenderer } from '~~/shared/site-layout-renderer'
import type { LayoutElement } from '~~/shared/site-layout'
import LayoutGroup from './LayoutGroup.vue'
import LayoutBlock from './LayoutBlock'

type ReadyProjection = Extract<LayoutRenderProjection, { status: 'ready' }>
type ElementView = { element: ResolvedLayoutElement }

const props = defineProps<{ projection: ReadyProjection, editableMenus?: boolean }>()
const emit = defineEmits<{ editMenu: [menuId: string] }>()
const route = useRoute()
const colorMode = useColorMode()

// Security boundary: the validated semantic type is the only persisted value
// that enters this exhaustive code-owned registry. No API string is resolved
// as a Vue component, import, class, slot, Nuxt UI payload, or Nuxt layout.
const elementRegistry = defineLayoutRendererRegistry<ElementView>({
  paragraph: element => ({ element }),
  heading: element => ({ element }),
  image: element => ({ element }),
  spacer: element => ({ element }),
  grouper: element => ({ element }),
  columns: element => ({ element }),
  divider: element => ({ element }),
  search: element => ({ element }),
  'page-content': element => ({ element: element as ResolvedLayoutElement }),
  'site-logo': element => ({ element: element as ResolvedLayoutElement }),
  'site-title': element => ({ element: element as ResolvedLayoutElement }),
  menu: element => ({ element: element as ResolvedLayoutElement }),
  'page-list': element => ({ element: element as ResolvedLayoutElement }),
  'table-of-contents': element => ({ element: element as ResolvedLayoutElement }),
  copyright: element => ({ element: element as ResolvedLayoutElement })
})

const resolvedById = computed(() => new Map(props.projection.elements.map(element => [element.id, element])))
const regions = computed(() => props.projection.document.grid.regions.map(region => ({
  region,
  elements: props.projection.document.elements
    .filter(element => !element.parent && element.region === region.id)
    .sort((left, right) => left.order - right.order)
    .flatMap((element) => {
      const resolved = resolvedById.value.get(element.id)
      if (!resolved) return []
      return [resolveLayoutRenderer(elementRegistry, element as LayoutElement)(resolved as never)]
    })
})))
const hasPageContent = computed(() => props.projection.elements.some(element => element.type === 'page-content'))

function regionStyle(region: ReadyProjection['document']['grid']['regions'][number]) {
  return {
    '--layout-mobile-row': region.placement.mobile.row,
    '--layout-mobile-column': region.placement.mobile.column,
    '--layout-mobile-span': region.placement.mobile.span,
    '--layout-tablet-row': region.placement.tablet.row,
    '--layout-tablet-column': region.placement.tablet.column,
    '--layout-tablet-span': region.placement.tablet.span,
    '--layout-desktop-row': region.placement.desktop.row,
    '--layout-desktop-column': region.placement.desktop.column,
    '--layout-desktop-span': region.placement.desktop.span
  } as CSSProperties
}

function menuItems(element: Extract<ResolvedLayoutElement, { type: 'menu' }>) {
  if (element.props.menu.status !== 'ready') return []
  return resolvedMenuNavigationItems(element.props.menu.document, route.fullPath)
}

const theme = computed(() => props.projection.theme)
const documentPreview = computed(() => {
  const { visibility, documentKind } = props.projection.context
  return visibility === 'preview' && (documentKind === 'content' || documentKind === 'page')
})
const themeAdapterStyle = computed(() => haloThemeAdapterStyle())
const renderedColorMode = computed(() => colorMode.preference === 'dark'
  ? 'dark'
  : colorMode.preference === 'light' ? 'light' : 'default')
const themeStylesheets = computed(() => [theme.value.stylesheetUrl])
const colorModeBridgeScript = computed(() => {
  const preference = theme.value.colorMode
  return `(function(){var p="${preference}",m=p==="system"?(window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):p,e=document.documentElement,h=window.__NUXT_COLOR_MODE__;e.classList.remove("light","dark");e.classList.add(m);e.style.colorScheme=m;if(h){h.preference=p;h.value=m}})()`
})

watch(() => documentPreview.value ? undefined : theme.value.colorMode, (preference) => {
  if (preference) colorMode.preference = preference
}, { immediate: true, flush: 'sync' })
useHead(() => ({
  titleTemplate: title => title || props.projection.site.siteName,
  htmlAttrs: { lang: props.projection.site.locale },
  bodyAttrs: {
    class: 'site-theme-adapter',
    'data-halo-theme-enabled': 'true',
    'data-halo-color-mode': renderedColorMode.value,
    style: themeAdapterStyle.value
  },
  link: [
    { rel: 'stylesheet', href: '/branding/layout.css' },
    { key: 'halo-layout-favicon', rel: 'icon' as const, href: props.projection.site.faviconUrl },
    { key: 'halo-layout-apple-touch-icon', rel: 'apple-touch-icon' as const, href: props.projection.site.faviconUrl },
    ...themeStylesheets.value.map(href => ({ key: `halo-stylesheet-${href}`, rel: 'stylesheet' as const, href }))
  ],
  meta: [
    { key: 'halo-layout-description', name: 'description', content: props.projection.site.description, tagPriority: 'low' },
    { key: 'halo-layout-og-title', property: 'og:title', content: props.projection.site.siteName, tagPriority: 'low' },
    { key: 'halo-layout-og-description', property: 'og:description', content: props.projection.site.description, tagPriority: 'low' },
    { key: 'halo-layout-og-image', property: 'og:image', content: props.projection.site.socialImageUrl, tagPriority: 'low' },
    { key: 'halo-layout-twitter-card', name: 'twitter:card', content: 'summary_large_image', tagPriority: 'low' }
  ],
  script: documentPreview.value
    ? []
    : [{
        key: 'halo-layout-color-mode-bridge',
        id: 'halo-layout-color-mode-bridge',
        tagPriority: 'low',
        innerHTML: colorModeBridgeScript.value
      }]
}))
</script>

<template>
  <div
    class="layout-runtime site-shell"
    data-layout-renderer
    :data-layout-id="props.projection.layoutId"
    :data-layout-revision="props.projection.layoutRevision"
    :data-theme-revision="props.projection.theme.revision"
    data-halo-theme-enabled="true"
    :data-halo-color-mode="renderedColorMode"
    :data-layout-gap="props.projection.document.grid.gap"
    :data-layout-max-width="props.projection.document.grid.maxWidth"
    :style="themeAdapterStyle"
  >
    <div class="layout-runtime-grid" :style="layoutGridStyle(props.projection.document.grid)">
      <section
        v-for="regionView in regions"
        :key="regionView.region.id"
        class="layout-runtime-region"
        :data-layout-region="regionView.region.id"
        :data-layout-flow="regionView.region.flow"
        :data-mobile-visible="regionView.region.placement.mobile.visibility === 'visible'"
        :data-tablet-visible="regionView.region.placement.tablet.visibility === 'visible'"
        :data-desktop-visible="regionView.region.placement.desktop.visibility === 'visible'"
        :style="regionStyle(regionView.region)"
      >
        <LayoutGroup v-for="root in regionView.elements" :key="root.element.id" v-slot="view" :element="root.element" :elements="projection.elements">
          <main
            v-if="view.element.type === 'page-content'"
            class="layout-page-content"
            data-layout-element="page-content"
          >
            <slot />
          </main>

          <LayoutBlock
            v-else-if="view.element.type === 'paragraph' || view.element.type === 'heading' || view.element.type === 'image'"
            :block="view.element"
          />

          <div v-else-if="view.element.type === 'spacer'" data-layout-element="spacer" :data-spacer="view.element.props.size" aria-hidden="true" :style="{ flex: layoutSpacerFlex(view.element.props.size) }" />

          <hr v-else-if="view.element.type === 'divider'" class="layout-divider" data-layout-element="divider">

          <form
            v-else-if="view.element.type === 'search'"
            class="layout-search"
            data-layout-element="search"
            role="search"
            action="/search"
            method="get"
          >
            <input type="search" name="q" aria-label="Search this site" maxlength="256" required>
            <button type="submit">Search</button>
          </form>

          <div
            v-else-if="view.element.type === 'site-logo'"
            class="layout-site-logo"
            data-layout-element="site-logo"
            :data-logo-size="view.element.props.size"
          >
            <NuxtLink v-if="view.element.props.logoUrl && view.element.props.link === 'home'" to="/" :aria-label="`${view.element.props.siteName} home`">
              <img :src="view.element.props.logoUrl" :alt="view.element.props.siteName">
            </NuxtLink>
            <img v-else-if="view.element.props.logoUrl" :src="view.element.props.logoUrl" :alt="view.element.props.siteName">
            <span v-else data-layout-element-empty aria-hidden="true" />
          </div>

          <div
            v-else-if="view.element.type === 'site-title'"
            class="layout-site-title"
            data-layout-element="site-title"
            :data-emphasis="view.element.props.emphasis"
          >
            <NuxtLink v-if="view.element.props.link === 'home'" to="/">{{ view.element.props.siteName }}</NuxtLink>
            <span v-else>{{ view.element.props.siteName }}</span>
          </div>

          <nav
            v-else-if="view.element.type === 'menu'"
            class="layout-menu"
            data-layout-element="menu"
            :aria-label="view.element.props.menu.status === 'ready' ? view.element.props.menu.name : 'Site navigation'"
          >
            <UButton
              v-if="editableMenus"
              color="primary"
              variant="outline"
              size="sm"
              icon="i-lucide-pencil"
              class="mb-2"
              :aria-label="`Edit ${view.element.props.menu.status === 'ready' ? view.element.props.menu.name : 'navigation'} here`"
              @click="emit('editMenu', view.element.props.menuSetId)"
            >
              {{ menuItems(view.element).length ? 'Edit navigation' : 'Add navigation here' }}
            </UButton>
            <UNavigationMenu
              v-if="menuItems(view.element).length"
              :items="menuItems(view.element)"
              :ui="view.element.props.orientation === 'horizontal' ? { list: 'flex-wrap', item: 'py-0.5', linkLabel: 'whitespace-normal break-words' } : {}"
              :orientation="view.element.props.orientation"
            />
            <span v-else data-layout-element-empty aria-hidden="true" />
          </nav>

          <nav
            v-else-if="view.element.type === 'page-list'"
            class="layout-page-list"
            data-layout-element="page-list"
            aria-label="Pages"
          >
            <LayoutBlock v-for="(block, index) in view.element.props.intro" :key="index" :block="block" />
            <ul>
              <li v-for="item in view.element.props.items" :key="item.id">
                <NuxtLink external :to="item.path" :aria-current="route.path === item.path ? 'page' : undefined">{{ item.title }}</NuxtLink>
              </li>
            </ul>
          </nav>

          <nav
            v-else-if="view.element.type === 'table-of-contents'"
            class="layout-table-of-contents"
            data-layout-element="table-of-contents"
            aria-label="Table of contents"
          >
            <LayoutBlock v-for="(block, index) in view.element.props.intro" :key="index" :block="block" />
            <ol v-if="view.element.props.marker === 'ordered'">
              <li v-for="item in view.element.props.items" :key="item.id" :data-heading-level="item.level">
                <a :href="`#${item.id}`">{{ item.text }}</a>
              </li>
            </ol>
            <ul v-else>
              <li v-for="item in view.element.props.items" :key="item.id" :data-heading-level="item.level">
                <a :href="`#${item.id}`">{{ item.text }}</a>
              </li>
            </ul>
          </nav>

          <small
            v-else-if="view.element.type === 'copyright'"
            class="layout-copyright"
            data-layout-element="copyright"
          >{{ view.element.props.text }}</small>
        </LayoutGroup>
      </section>

      <main v-if="!hasPageContent" class="layout-page-content" data-layout-element="page-content-fallback">
        <slot />
      </main>
    </div>
  </div>
</template>
