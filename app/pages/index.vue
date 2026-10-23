<script setup lang="ts">
import type { HalopressItem } from '~/composables/useHalopressQuery'
import type { LayoutRenderProjection } from '~~/shared/layout-rendering'

definePageMeta({ layout: false })
type Collection = { schemaKey: string, title: string, activeVersion: number }
const [{ data, error }, { presentation }] = await Promise.all([
  useFetch<{ schemas: Collection[], items: HalopressItem[], layout: LayoutRenderProjection }>('/api/delivery/home'),
  useSitePresentation()
])
useSeoMeta({ title: () => presentation.value.general.siteName, description: () => presentation.value.general.description })
</script>

<template>
  <SitePublicFrame :projection="data?.layout">
    <UContainer v-if="error" class="py-12"><UAlert title="Unable to load stories" description="Please refresh to try again." icon="i-lucide-circle-alert" color="error" variant="subtle" /></UContainer>
    <SiteHomeContent v-else :schemas="data?.schemas ?? []" :items="data?.items ?? []" :presentation="presentation" />
  </SitePublicFrame>
</template>
