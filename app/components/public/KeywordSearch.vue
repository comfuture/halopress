<script setup lang="ts">
import type { KeywordSearchFilter, KeywordSearchResponse } from '~~/shared/keyword-search'

const props = withDefaults(defineProps<{
  initialQuery?: string
  schemaKeys?: string[]
  filters?: KeywordSearchFilter[]
  operator?: 'all' | 'any'
  autoSearch?: boolean
  title?: string
  description?: string
  headingTag?: 'h1' | 'h2' | 'h3'
}>(), {
  initialQuery: '', schemaKeys: () => [], filters: () => [], operator: 'all',
  autoSearch: false, title: 'Search', description: 'Find something worth reading.', headingTag: 'h1'
})
const emit = defineEmits<{ submitted: [query: string] }>()
const input = ref(props.initialQuery)
const submitted = ref(props.autoSearch ? props.initialQuery : '')
const cursor = ref<string | null>(null)
const body = computed(() => ({
  contractVersion: 2, query: submitted.value, operator: props.operator,
  schemaKeys: props.schemaKeys, filters: props.filters, cursor: cursor.value
}))
// Awaiting here intentionally includes initial search results in SSR HTML.
const { data, pending, error, execute, clear } = await useFetch<KeywordSearchResponse>('/api/keyword-search', {
  method: 'POST', body, immediate: Boolean(submitted.value.trim()), watch: false
})
const items = ref<KeywordSearchResponse['items']>(data.value?.items ?? [])
watch(data, value => {
  items.value = cursor.value ? [...items.value, ...(value?.items ?? [])] : value?.items ?? []
})
async function search(query: string) {
  submitted.value = query.normalize('NFC').replace(/\s+/gu, ' ').trim()
  clear()
  cursor.value = null
  items.value = []
  if (submitted.value) await execute()
}
async function submit() {
  emit('submitted', input.value.trim())
  await search(input.value)
}
async function loadMore() {
  if (!data.value?.nextCursor || pending.value) return
  cursor.value = data.value.nextCursor
  await execute()
}
watch(() => props.initialQuery, async query => {
  input.value = query
  if (query !== submitted.value) await search(query)
})
watch(() => JSON.stringify([props.schemaKeys, props.filters, props.operator]), () => search(submitted.value))
</script>

<template>
  <section class="space-y-6" aria-label="Search published content">
    <div>
      <component :is="headingTag" class="text-2xl font-semibold tracking-tight text-highlighted">{{ title }}</component>
      <p class="mt-2 text-sm text-muted">{{ description }}</p>
    </div>
    <form role="search" class="flex gap-2" @submit.prevent="submit">
      <UInput v-model="input" type="search" icon="i-lucide-search" size="lg" placeholder="Search titles and summaries…" aria-label="Search titles and summaries" class="min-w-0 flex-1" />
      <UButton type="submit" size="lg" :loading="pending">Search</UButton>
    </form>
    <p role="status" aria-live="polite" class="text-sm text-muted">
      {{ pending ? 'Searching…' : submitted ? `${items.length} results` : 'Search published titles and summaries.' }}
    </p>
    <UAlert v-if="error" title="Unable to search" description="Please try again." color="error" variant="subtle">
      <template #actions><UButton color="error" variant="soft" @click="execute()">Retry</UButton></template>
    </UAlert>
    <div v-else-if="items.length" class="divide-y divide-default border-y border-default">
      <NuxtLink v-for="item in items" :key="item.id" :to="item.to" class="group flex items-start justify-between gap-6 py-6 focus-visible:outline-primary">
        <div class="min-w-0">
          <p class="mb-2 text-xs font-medium uppercase tracking-widest text-muted">{{ item.schemaKey }}</p>
          <h3 class="text-xl font-semibold tracking-tight text-highlighted group-hover:text-primary">{{ item.title || 'Untitled' }}</h3>
          <p v-if="item.description" class="mt-2 line-clamp-2 text-sm leading-relaxed text-muted">{{ item.description }}</p>
        </div>
        <UIcon name="i-lucide-arrow-up-right" class="mt-1 size-5 shrink-0 text-dimmed transition-colors group-hover:text-primary" />
      </NuxtLink>
    </div>
    <UAlert v-else-if="submitted && !pending" title="No matches yet" description="Try another word or a shorter phrase." icon="i-lucide-search" variant="subtle" />
    <UButton v-if="submitted && data?.nextCursor" variant="outline" color="neutral" :loading="pending" @click="loadMore">Load more results</UButton>
  </section>
</template>
