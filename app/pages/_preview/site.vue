<script setup lang="ts">
import type { PublishedHome } from '~~/shared/published-home'
import { setResponseHeader } from 'h3'
import type { LayoutRenderProjection } from '~~/shared/layout-rendering'
import type { HalopressItem } from '~/composables/useHalopressQuery'
import LayoutRenderer from '~/components/layout-renderer/LayoutRenderer.vue'

definePageMeta({ layout: false })
useSeoMeta({ robots: 'noindex, nofollow, noarchive' })
if (import.meta.server) {
  const event = useRequestEvent()
  if (event) {
    setResponseHeader(event, 'Cache-Control', 'private, no-store')
    setResponseHeader(event, 'X-Robots-Tag', 'noindex, nofollow, noarchive')
    setResponseHeader(event, 'Content-Security-Policy', 'frame-ancestors \'self\'')
  }
}
const route = useRoute()
const { data: projection, error } = await useFetch<LayoutRenderProjection>('/api/preview/site', { query: { selection: route.query.selection || '' } })
const { data: home } = await useFetch<{ schemas: Array<{ schemaKey: string, title: string, activeVersion: number }>, items: HalopressItem[], home: PublishedHome | null }>('/api/delivery/home')
const { presentation } = await useSitePresentation()

function editMenu(menuId: string) {
  window.parent.postMessage({ type: 'halopress:edit-menu', menuId }, window.location.origin)
}
// Keep ordinary preview navigation inside the builder. The explicit edit
// buttons remain interactive and post only a validated menu resource ID.
function stopNavigation(event: MouseEvent) {
  if ((event.target as Element).closest('a')) event.preventDefault()
}
</script>

<template>
  <div @click.capture="stopNavigation">
    <UAlert v-if="error" title="Preview unavailable" description="Reload the preview or choose another layout." color="error" variant="subtle" />
    <LayoutRenderer v-else-if="projection?.status === 'ready'" :projection="projection" editable-menus @edit-menu="editMenu">
      <SiteTemplateHome v-if="home?.home" :page="home.home" />
      <SiteHomeContent v-else :schemas="home?.schemas ?? []" :items="home?.items ?? []" :presentation="presentation" />
    </LayoutRenderer>
    <template v-else>
      <div class="flex justify-center border-b border-default p-3"><UButton icon="i-lucide-pencil" variant="outline" @click="editMenu('global-navigation')">Edit main navigation here</UButton></div>
      <SitePublicFrame :projection="projection">
        <SiteTemplateHome v-if="home?.home" :page="home.home" />
        <SiteHomeContent v-else :schemas="home?.schemas ?? []" :items="home?.items ?? []" :presentation="presentation" />
      </SitePublicFrame>
    </template>
  </div>
</template>
