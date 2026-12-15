<script setup lang="ts">
import type { CollectionDesign, CollectionRow } from '~~/shared/collection-design'
const props = defineProps<{ items: CollectionRow[], design: CollectionDesign }>()
const layoutClass = computed(() => ({
  list: 'divide-y divide-default',
  blog: 'mx-auto max-w-3xl space-y-12',
  cards: 'grid gap-x-6 gap-y-10 @xl:grid-cols-2',
  'catalog-grid': 'grid gap-x-5 gap-y-8 @xl:grid-cols-2 @4xl:grid-cols-3'
})[props.design.template || 'list'])
</script>

<template>
  <div v-if="items.length" :class="layoutClass">
    <NuxtLink v-for="item in items" :key="item.id" external :to="item.to"
      class="group block min-w-0 focus-visible:outline-primary"
      :class="design.template === 'list' ? 'flex items-center gap-4 py-5' : ''">
      <div v-if="item.image && design.image !== false" class="overflow-hidden rounded-md bg-elevated"
        :class="design.template === 'list' ? 'aspect-square w-20 shrink-0' : 'mb-4 aspect-video'">
        <AssetImage :src="item.image" :alt="item.title || ''" preset="card" sizes="(max-width: 640px) 100vw, 50vw" class="h-full w-full object-cover motion-safe:transition-transform group-hover:scale-[1.02]" />
      </div>
      <div class="min-w-0">
        <time v-if="design.date" class="text-sm text-muted">{{ new Date(item.updatedAt * 1000).toISOString().slice(0, 10) }}</time>
        <h2 class="font-semibold tracking-tight text-highlighted group-hover:underline" :class="design.template === 'blog' ? 'text-3xl' : 'text-xl'">{{ item.title || 'Untitled' }}</h2>
        <p v-if="item.description && design.summary !== false" class="mt-2 text-muted" :class="design.template === 'blog' ? 'line-clamp-6 leading-relaxed' : 'line-clamp-3'">{{ item.description }}</p>
      </div>
    </NuxtLink>
  </div>
  <p v-else role="status" class="border-y border-default py-14 text-center text-muted">No matching stories.</p>
</template>
