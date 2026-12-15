<script setup lang="ts">
import type { PublishedHome } from '~~/shared/published-home'
import type { HalopressItem } from '~/composables/useHalopressQuery'
import type { LayoutRenderProjection } from '~~/shared/layout-rendering'

definePageMeta({ layout: false })
type Collection = { schemaKey: string, title: string, activeVersion: number }
const route = useRoute()
const endpoint = computed(() => {
  const search = route.fullPath.split('#')[0]!.split('?').slice(1).join('?')
  return '/api/delivery/home' + (search ? '?' + search : '')
})
const [{ data, error }, { presentation }] = await Promise.all([
  useFetch<{ schemas: Collection[], items: HalopressItem[], layout: LayoutRenderProjection, home: PublishedHome | null }>(endpoint),
  useSitePresentation()
])
useSeoMeta({ title: () => presentation.value.general.siteName, description: () => presentation.value.general.description })
</script>

<template>
  <SitePublicFrame :projection="data?.layout">
    <UContainer v-if="error" class="py-12"><UAlert title="Unable to load stories" description="Please refresh to try again." icon="i-lucide-circle-alert" color="error" variant="subtle" /></UContainer>
    <SiteTemplateHome v-else-if="data?.home" :page="data.home" />
    <SiteHomeContent v-else :schemas="data?.schemas ?? []" :items="data?.items ?? []" :presentation="presentation" />
  </SitePublicFrame>
</template>
