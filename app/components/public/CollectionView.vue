<script setup lang="ts">
import type { KeywordSearchFilter } from '~~/shared/keyword-search'

defineProps<{
  title: string
  description: string
  schemaKey: string
  items: any[]
  pending: boolean
  template: 'list' | 'cards' | 'catalog-grid'
  query: string
  filters: KeywordSearchFilter[]
  hasPrev: boolean
  hasNext: boolean
}>()
defineEmits<{ search: [query: string], previous: [], next: [] }>()
</script>

<template>
  <section class="space-y-10">
    <div>
      <UBreadcrumb :items="[{ label: 'Home', to: '/' }, { label: title }]" class="mb-8" />
      <UPageHeader :title="title" :description="description" headline="Collection" :ui="{ title: 'text-4xl sm:text-5xl font-semibold tracking-tight', description: 'max-w-2xl leading-relaxed', root: 'border-b border-default pb-8' }" />
    </div>
    <PublicKeywordSearch :initial-query="query" :schema-keys="[schemaKey]" :filters="filters" :auto-search="Boolean(query)" title="Find a story" description="Search this collection’s published titles and summaries." heading-tag="h2" @submitted="$emit('search', $event)" />
    <template v-if="!query">
      <div class="flex items-center justify-between gap-4 border-b border-default pb-4"><h2 class="text-xs font-semibold uppercase tracking-widest text-muted">All stories</h2><span v-if="!pending" class="text-xs text-muted">{{ items.length }} on this page</span></div>
      <div v-if="pending" aria-label="Loading stories" class="space-y-4"><USkeleton v-for="n in 3" :key="n" class="h-28 w-full rounded-xl" /></div>
      <PublicContentCollectionRenderer v-else :items="items" :schema-key="schemaKey" :template="template" />
      <nav class="flex items-center justify-between border-t border-default pt-6" aria-label="Collection pages">
        <UButton icon="i-lucide-arrow-left" variant="outline" color="neutral" :disabled="!hasPrev || pending" @click="$emit('previous')">Previous</UButton>
        <UButton trailing-icon="i-lucide-arrow-right" variant="outline" color="neutral" :disabled="!hasNext || pending" @click="$emit('next')">Next</UButton>
      </nav>
    </template>
  </section>
</template>
