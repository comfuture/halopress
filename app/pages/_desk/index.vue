<script setup lang="ts">
definePageMeta({ layout: 'desk' })
const { collections, pending, error, refresh } = useDeskCollections()
const { data: recent, error: recentError, refresh: refreshRecent } = useFetch('/api/recent')
const locale = useDisplayLocale()
const timeZone = useDisplayTimeZone()
const titles = computed(() => new Map(collections.value.map(item => [item.schemaKey, item.title])))
const toast = useToast()
const starting = ref(false)

async function bootstrap() {
  starting.value = true
  try {
    await $fetch('/api/system/bootstrap', { method: 'POST' })
    await refresh()
  } catch (error: any) {
    toast.add({ title: 'Unable to create starter', description: error?.statusMessage || 'Please try again.', color: 'error' })
  } finally {
    starting.value = false
  }
}
</script>

<template>
  <UDashboardPanel id="desk-home">
    <template #header>
      <DeskNavbar title="Collections">
        <template #actions>
          <UButton to="/_desk/schemas/new" icon="i-lucide-plus">New schema</UButton>
        </template>
      </DeskNavbar>
    </template>
    <template #body>
      <div class="mx-auto flex w-full max-w-6xl flex-col items-start gap-8 lg:flex-row">
        <section aria-label="Collections" class="w-full min-w-0 flex-1">
          <div v-if="pending" class="space-y-3" aria-label="Loading collections"><USkeleton v-for="n in 3" :key="n" class="h-12" /></div>
          <UAlert v-else-if="error" title="Unable to load collections" color="error" variant="subtle"><template #actions><UButton color="error" variant="soft" @click="refresh()">Retry</UButton></template></UAlert>
          <div v-else-if="collections.length" class="divide-y divide-default border-b border-default">
            <div v-for="schema in collections" :key="schema.schemaKey" class="flex items-center gap-3 py-2">
              <NuxtLink :to="`/_desk/content/${schema.schemaKey}`" class="flex min-w-0 flex-1 items-center gap-3 py-2 text-sm font-medium text-highlighted hover:text-primary">
                <UIcon name="i-lucide-files" class="size-5 shrink-0 text-muted" />
                <span class="truncate">{{ schema.title || schema.schemaKey }}</span>
              </NuxtLink>
              <UButton :to="`/_desk/schemas/${schema.schemaKey}`" icon="i-lucide-braces" color="neutral" variant="ghost" size="sm" :aria-label="`Edit ${schema.title || schema.schemaKey} schema`">v{{ schema.activeVersion }}</UButton>
              <UButton :to="`/_desk/content/${schema.schemaKey}/new`" icon="i-lucide-plus" variant="soft" size="sm" :aria-label="`New ${schema.title || schema.schemaKey}`">New</UButton>
            </div>
          </div>
          <UEmpty v-else title="No collections" icon="i-lucide-files" variant="naked">
            <template #actions>
              <UButton variant="soft" icon="i-lucide-plus" :loading="starting" @click="bootstrap">Create Article collection</UButton>
            </template>
          </UEmpty>
          <section v-if="recent?.length || recentError" class="mt-9">
            <h2 class="mb-2 text-sm font-semibold text-highlighted">Recently edited</h2>
            <UAlert v-if="recentError" title="Unable to load recent documents" color="error">
              <template #actions><UButton variant="soft" @click="refreshRecent()">Retry</UButton></template>
            </UAlert>
            <div v-else class="divide-y divide-default">
              <NuxtLink
                v-for="item in recent"
                :key="item.id"
                :to="item.schemaKey ? `/_desk/content/${item.schemaKey}/${item.id}` : `/_desk/pages/${item.id}`"
                class="flex items-center gap-3 py-3 text-sm hover:text-primary"
              >
                <UIcon :name="item.schemaKey ? 'i-lucide-file-text' : 'i-lucide-panels-top-left'" class="size-4 shrink-0 text-muted" />
                <span class="min-w-0 flex-1 truncate font-medium">{{ item.title || 'Untitled' }}</span>
                <span class="max-w-1/3 truncate text-xs text-muted">{{ item.schemaKey ? titles.get(item.schemaKey) || item.schemaKey : 'Page' }}</span>
                <time :datetime="item.updatedAt" class="hidden w-40 text-right text-xs text-muted sm:block">
                  {{ formatDateTime(item.updatedAt, locale, { timeZone }) }}
                </time>
              </NuxtLink>
            </div>
          </section>
        </section>
        <OnboardingWidget class="w-full lg:w-72" />
      </div>
    </template>
  </UDashboardPanel>
</template>
