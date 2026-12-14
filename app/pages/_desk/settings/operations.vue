<script setup lang="ts">
definePageMeta({ layout: 'desk' })

const { collections, pending, error, refresh } = useDeskCollections()
</script>

<template>
  <SettingsShell title="Operations">
    <section>
      <h2 class="mb-2 font-semibold text-highlighted">Publishing</h2>
      <USkeleton v-if="pending" class="h-12" />
      <UAlert v-else-if="error" title="Could not load collections" color="error" variant="subtle">
        <template #actions><UButton @click="refresh()">Retry</UButton></template>
      </UAlert>
      <template v-else>
        <div v-for="item in collections" :key="item.schemaKey" class="flex items-center gap-3 border-b border-default py-2">
          <UButton :to="`/_desk/content/${item.schemaKey}`" color="neutral" variant="ghost" icon="i-lucide-files" class="min-w-0 flex-1 truncate">
            {{ item.title || item.schemaKey }}
          </UButton>
          <UButton :to="`/_desk/schemas/${item.schemaKey}`" color="neutral" variant="outline" size="sm" icon="i-lucide-braces">Schema v{{ item.activeVersion }}</UButton>
        </div>
        <UButton v-if="!collections.length" to="/_desk/schemas/new" icon="i-lucide-plus" variant="soft">Create a collection</UButton>
      </template>
      <UButton to="/_desk/pages" color="neutral" variant="ghost" icon="i-lucide-panels-top-left" class="mt-2 w-full">Pages</UButton>
    </section>
    <section>
      <h2 class="mb-3 font-semibold text-highlighted">Search published content</h2>
      <form action="/search" target="_blank" class="flex gap-2">
        <UInput name="q" type="search" aria-label="Search published content" placeholder="Title or keyword" class="min-w-0 flex-1" />
        <UButton type="submit" trailing-icon="i-lucide-arrow-up-right">Search site</UButton>
      </form>
    </section>
  </SettingsShell>
</template>
