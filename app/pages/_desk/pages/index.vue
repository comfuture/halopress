<script setup lang="ts">
definePageMeta({
  layout: 'desk'
})

const locale = useDisplayLocale()
const timeZone = useDisplayTimeZone()
const status = ref<'all' | 'draft' | 'published' | 'archived' | 'deleted'>('all')
const pageNumber = ref(1)
watch(status, () => {
  pageNumber.value = 1
}, { flush: 'sync' })
const query = computed(() => ({
  limit: 30,
  offset: (pageNumber.value - 1) * 30,
  status: status.value === 'all' ? undefined : status.value
}))
const statusOptions = [
  { label: 'Active pages', value: 'all' },
  { label: 'Draft', value: 'draft' },
  { label: 'Published', value: 'published' },
  { label: 'Archived', value: 'archived' },
  { label: 'Deleted', value: 'deleted' }
]
const { data, pending, error, refresh } = useFetch<{ hasMore: boolean, items: Array<{ id: string; title: string | null; publicPath: string | null; publicationState: string; status: string; createdAt: string; updatedAt: string }> }>('/api/page', {
  query
})

const formatUpdatedAt = (value: string) => formatDateTime(value, locale.value, { timeZone: timeZone.value })
</script>

<template>
  <UDashboardPanel id="desk-pages">
    <template #header>
      <DeskNavbar title="Pages">
        <template #actions>
          <UFieldGroup>
            <UButton icon="i-lucide-plus" to="/_desk/pages/new">New page</UButton>
            <UDropdownMenu :items="[{ label: 'Use starter page', to: '/_desk/pages/new?template=starter', icon: 'i-lucide-panels-top-left' }]">
              <UButton icon="i-lucide-chevron-down" aria-label="Page templates" />
            </UDropdownMenu>
          </UFieldGroup>
        </template>
      </DeskNavbar>

      <UDashboardToolbar>
        <template #left>
          <USelect v-model="status" aria-label="Page status" :items="statusOptions" class="w-44" />
        </template>
        <template #right>
          <UButton
            color="neutral"
            variant="ghost" aria-label="Refresh pages"
            icon="i-lucide-rotate-cw"
            :loading="pending"
            @click="refresh()"
          />
        </template>
      </UDashboardToolbar>
    </template>

    <template #body>
      <USkeleton v-if="pending" class="h-14 w-full" aria-label="Loading pages" />
      <UAlert v-else-if="error" title="Unable to load pages" color="error" />
      <UEmpty v-else-if="!data?.items.length" title="No pages" icon="i-lucide-file" variant="naked" />
      <div v-else class="divide-y divide-default">
        <NuxtLink v-for="page in data.items" :key="page.id" :to="`/_desk/pages/${page.id}`" class="flex items-center gap-3 py-3 text-sm hover:bg-muted/50">
          <UIcon name="i-lucide-file-text" class="size-4 shrink-0 text-muted" />
          <span class="min-w-0 flex-1 truncate font-medium text-highlighted">{{ page.title || 'Untitled page' }}</span>
          <span class="hidden w-1/4 truncate text-muted md:block">{{ page.publicPath }}</span>
          <UBadge :color="page.publicationState === 'published-with-draft' ? 'warning' : page.status === 'published' ? 'success' : 'neutral'" variant="subtle" class="capitalize">
            {{ page.publicationState === 'published-with-draft' ? 'Unpublished changes' : page.status }}
          </UBadge>
          <time :datetime="page.updatedAt" class="hidden w-48 text-right text-muted sm:block">{{ formatUpdatedAt(page.updatedAt) }}</time>
        </NuxtLink>
      </div>
      <DeskPagination v-model="pageNumber" :pending="pending" :has-more="data?.hasMore" />
    </template>
  </UDashboardPanel>
</template>
