<script setup lang="ts">
import { setResponseStatus } from 'h3'
import { publicPathFromDecodedSegments, publicPathToHref } from '~~/shared/public-routing'
import { collectionRequestQuery } from '~~/shared/collection-filters'
import type { CollectionFeed } from '~~/shared/collection-design'

definePageMeta({ layout: false, key: route => String(route.params.schema) })

const route = useRoute()
const headers = import.meta.server ? usePublicPageDeliveryHeaders() : null
let path: string
try {
  path = publicPathFromDecodedSegments([String(route.params.schema)])
} catch {
  headers?.applyPrivateNoindex()
  throw createError({ statusCode: 404, statusMessage: 'Not Found' })
}
const routeResult = await useFetch('/api/delivery/route', { query: { path, includeLayout: 1 } })
const resolved = routeResult.data.value as typeof routeResult.data.value & { canonicalPath: string, documentId: string }
if (!resolved || resolved.documentKind !== 'schema') {
  headers?.applyPrivateNoindex()
  throw createError({ statusCode: 404, statusMessage: 'Not Found' })
}
if (resolved.routeKind === 'alias') {
  headers?.applyPublic()
  await navigateTo({ path: publicPathToHref(resolved.canonicalPath), query: route.query }, { redirectCode: 301 })
}

// Use the exact search string. Converting to a single-value object would lose
// repeated filters, literal plus signs and comma-containing enum values.
const endpoint = computed(() => {
  const search = route.fullPath.split('#')[0]!.split('?').slice(1).join('?')
  return '/api/delivery/collection/' + encodeURIComponent(resolved.documentId) + collectionRequestQuery(search)
})
const { data, pending, error, refresh } = await useFetch<CollectionFeed>(endpoint, { retry: 0 })
if (import.meta.server) {
  if (error.value) {
    headers?.applyPrivateNoindex()
    const event = useRequestEvent()
    if (event) setResponseStatus(event, error.value.statusCode || 500, 'Collection unavailable')
  } else {
    headers?.applyPublic()
    useResponseHeader('Cache-Control').value = 'public, max-age=0, must-revalidate'
  }
}
usePublicRouteSeo(computed(() => ({
  ...resolved.seo,
  title: data.value?.heading && data.value.heading !== data.value.title
    ? data.value.heading + ' · ' + resolved.seo.title
    : resolved.seo.title
})))
const main = useTemplateRef('main')
watch(endpoint, () => main.value?.focus({ preventScroll: true }))
</script>

<template>
  <SitePublicFrame :projection="resolved.layout">
    <div ref="main" tabindex="-1" class="mx-auto w-full max-w-6xl px-4 py-8 outline-none sm:px-6 sm:py-12" :aria-busy="pending" aria-live="polite">
      <div v-if="pending" role="status" class="py-12 text-muted">Loading…</div>
      <UAlert v-else-if="error || !data" title="Unable to load this collection" color="error">
        <template #actions>
          <UButton :to="resolved.canonicalPath" variant="outline" color="neutral">Clear filters</UButton>
          <UButton @click="refresh()">Retry</UButton>
        </template>
      </UAlert>
      <PublicCollectionView v-else :feed="data" :schema-key="resolved.documentId" />
    </div>
  </SitePublicFrame>
</template>
