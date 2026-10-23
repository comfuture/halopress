<script setup lang="ts">
import type { HalopressItem } from '~/composables/useHalopressQuery'

type Collection = { schemaKey: string, title: string, activeVersion: number }
const [{ data, error }, { presentation }] = await Promise.all([
  useFetch<{ schemas: Collection[], items: HalopressItem[] }>('/api/delivery/home'),
  useSitePresentation()
])
const schemas = computed(() => data.value?.schemas ?? [])
const items = computed(() => data.value?.items ?? [])
const featured = computed(() => items.value[0])
const remaining = computed(() => items.value.slice(1))
const collectionName = (key: string) => schemas.value.find(schema => schema.schemaKey === key)?.title || key
const itemPath = (item: HalopressItem) => item.publicPath || `/${item.schemaKey}/${item.id}`
useSeoMeta({ title: () => presentation.value.general.siteName, description: () => presentation.value.general.description })
</script>

<template>
  <UContainer class="py-12 sm:py-20">
    <header class="mb-12 grid gap-6 border-b border-default pb-10 md:grid-cols-[1fr_auto] md:items-end">
      <div class="max-w-3xl">
        <p class="mb-4 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.2em] text-primary">
          <span class="size-1.5 rounded-full bg-primary" aria-hidden="true" /> The latest
        </p>
        <h1 class="text-4xl font-semibold tracking-tight text-highlighted sm:text-6xl">{{ presentation.general.siteName }}</h1>
        <p v-if="presentation.general.description" class="mt-5 max-w-2xl text-lg leading-relaxed text-muted">{{ presentation.general.description }}</p>
      </div>
      <UButton to="/search" icon="i-lucide-search" color="neutral" variant="outline" class="justify-self-start">Find a story</UButton>
    </header>

    <UAlert v-if="error" title="Unable to load stories" description="Please refresh to try again." icon="i-lucide-circle-alert" color="error" variant="subtle" />
    <div v-else class="grid gap-12 lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-16">
      <section class="min-w-0 space-y-10" aria-label="Latest stories">
        <UBlogPost v-if="featured" :title="featured.title || 'Untitled'" :description="featured.description || undefined" :to="itemPath(featured)" :badge="collectionName(featured.schemaKey)" :date="featured.updatedAt" variant="naked" :ui="{ title: 'text-3xl sm:text-4xl font-semibold tracking-tight', description: 'text-base leading-relaxed', body: 'p-0 pt-6' }">
          <template v-if="featured.image" #header>
            <AssetImage :src="featured.image" :alt="featured.title || ''" preset="content" sizes="(max-width: 1024px) 100vw, 800px" class="aspect-[16/9] w-full rounded-xl object-cover" loading="eager" />
          </template>
        </UBlogPost>
        <div v-if="remaining.length" class="border-t border-default">
          <div v-for="item in remaining" :key="item.id" class="border-b border-default py-8">
            <UBlogPost :title="item.title || 'Untitled'" :description="item.description || undefined" :date="item.updatedAt" :to="itemPath(item)" :badge="{ label: collectionName(item.schemaKey), color: 'neutral', variant: 'soft' }" variant="naked" :ui="{ body: 'p-0', title: 'text-xl font-semibold tracking-tight' }" />
          </div>
        </div>
        <div v-if="!items.length" class="rounded-xl border border-dashed border-default px-8 py-16 text-center">
          <UIcon name="i-lucide-book-open" class="mb-4 size-8 text-dimmed" />
          <h2 class="text-xl font-semibold text-highlighted">The next story starts here.</h2>
          <p class="mt-3 text-sm text-muted">Published stories will appear here. Check back soon.</p>
        </div>
      </section>
      <aside class="space-y-8 border-t border-default pt-8 lg:border-t-0 lg:border-l lg:pl-8 lg:pt-0" aria-label="Browse collections">
        <div>
          <h2 class="mb-4 text-xs font-semibold uppercase tracking-widest text-muted">Explore collections</h2>
          <nav class="divide-y divide-default" aria-label="Collections">
            <NuxtLink v-for="schema in schemas" :key="schema.schemaKey" :to="`/${schema.schemaKey}/`" class="group flex items-center justify-between gap-3 py-4 font-medium text-highlighted transition-colors hover:text-primary">
              {{ schema.title }}<UIcon name="i-lucide-arrow-up-right" class="size-4 text-dimmed group-hover:text-primary" />
            </NuxtLink>
          </nav>
          <p v-if="!schemas.length" class="text-sm leading-relaxed text-muted">Collections will appear as new stories are published.</p>
        </div>
        <div class="rounded-xl bg-elevated/50 p-5">
          <UIcon name="i-lucide-rss" class="mb-3 size-5 text-primary" />
          <h2 class="text-sm font-medium text-highlighted">A space for good stories.</h2>
          <p class="mt-2 text-sm leading-relaxed text-muted">Thoughtfully written. Simply published.</p>
        </div>
      </aside>
    </div>
  </UContainer>
</template>
