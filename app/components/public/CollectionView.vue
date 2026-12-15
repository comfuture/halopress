<script setup lang="ts">
import { collectionHref, collectionQueryKey } from '~~/shared/collection-filters'
import type { CollectionFeed } from '~~/shared/collection-design'
import { KEYWORD_SEARCH_MAX_FILTERS } from '~~/shared/keyword-search'

const props = defineProps<{ schemaKey: string, feed: CollectionFeed }>()
const search = ref('')
watch(() => props.feed.extras.q, value => { search.value = value ?? '' }, { immediate: true })
const formFields = computed(() => {
  const { cursor: _cursor, q: _q, ...other } = props.feed.extras
  return [
    ...Object.entries(other),
    ...Object.entries(props.feed.selections).flatMap(([key, values]) => values.map(value => [collectionQueryKey(key), value]))
  ]
})
function link(changes: Record<string, string>, selections = props.feed.selections) {
  return collectionHref(props.schemaKey, selections, { ...props.feed.extras, cursor: '', ...changes })
}
function toggle(field: CollectionFeed['facets'][number], option: string) {
  const selections = props.feed.selections
  const active = selections[field.key] ?? []
  const values = active.includes(option)
    ? active.filter(value => value !== option)
    : field.multiple ? [...active, option] : [option]
  if (values.length > 10 || (!active.length && Object.keys(selections).length >= KEYWORD_SEARCH_MAX_FILTERS)) return undefined
  return link({}, { ...selections, [field.key]: values })
}
</script>

<template>
  <section class="@container space-y-7">
    <header class="flex flex-wrap items-end justify-between gap-5 border-b border-default pb-6">
      <div class="min-w-0">
        <NuxtLink v-if="feed.heading !== feed.title" :to="collectionHref(schemaKey)" class="text-sm text-muted hover:underline">{{ feed.title }}</NuxtLink>
        <h1 class="text-3xl font-semibold tracking-tight text-highlighted sm:text-5xl">{{ feed.design.heading || feed.heading }}</h1>
        <p v-if="feed.description" class="mt-3 text-muted">{{ feed.description }}</p>
      </div>
      <form role="search" :action="collectionHref(schemaKey)" method="get" class="flex max-w-full gap-2" @submit.prevent="navigateTo(link({ q: search.trim() }))">
        <input v-for="([name, value], i) in formFields" :key="i" type="hidden" :name="name" :value="value">
        <UInput v-model="search" type="search" name="q" placeholder="Search…" aria-label="Search this collection" class="min-w-0 flex-1" />
        <UButton type="submit" icon="i-lucide-search" aria-label="Search" color="neutral" />
      </form>
    </header>
    <div v-if="feed.facets.length || feed.extras.q || Object.keys(feed.selections).length" class="space-y-3">
      <nav v-for="field in feed.facets" :key="field.key" :aria-label="field.label" class="flex flex-wrap items-center gap-2">
        <span class="mr-2 text-sm font-medium text-muted">{{ field.label }}</span>
        <UButton v-for="option in field.options" :key="option.value" color="neutral"
          :variant="feed.selections[field.key]?.includes(option.value) ? 'solid' : 'soft'"
          :aria-current="feed.selections[field.key]?.includes(option.value) ? 'true' : undefined"
          :to="toggle(field, option.value)" :disabled="!toggle(field, option.value)" :prefetch="false">
          {{ option.label }}
        </UButton>
        <NuxtLink v-if="feed.selections[field.key]?.length" class="text-sm text-muted underline"
          :to="link({}, { ...feed.selections, [field.key]: [] })">Clear {{ field.label }}</NuxtLink>
      </nav>
      <NuxtLink v-if="feed.extras.q || Object.keys(feed.selections).length" :to="link({ q: '' }, {})" class="text-sm text-muted underline">Clear filters</NuxtLink>
    </div>
    <PublicContentCollectionRenderer :items="feed.items" :design="feed.design" />
    <nav v-if="feed.previousCursor || feed.nextCursor" class="flex items-center justify-between gap-3 border-t border-default pt-5" aria-label="Collection pages">
      <UButton v-if="feed.previousCursor" :to="link({ cursor: feed.previousCursor })" icon="i-lucide-arrow-left" variant="outline" color="neutral">Previous</UButton>
      <UButton v-if="feed.nextCursor" :to="link({ cursor: feed.nextCursor })" trailing-icon="i-lucide-arrow-right" class="ml-auto" variant="outline" color="neutral">Next</UButton>
    </nav>
  </section>
</template>
