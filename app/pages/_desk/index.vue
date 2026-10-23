<script setup lang="ts">
definePageMeta({ layout: 'desk' })
type SchemaSummary = { schemaKey: string, title?: string, activeVersion: number }
const { data, pending, error, refresh } = useFetch<{ items: SchemaSummary[] }>('/api/schema/list')
const schemas = computed(() => data.value?.items ?? [])
const toast = useToast()
const starting = ref(false)
async function bootstrap() {
  starting.value = true
  try {
    await $fetch('/api/system/bootstrap', { method: 'POST' })
    await refresh()
    toast.add({ title: 'Your Article collection is ready', color: 'success' })
  } catch (error: any) {
    toast.add({ title: 'Unable to create starter', description: error?.statusMessage || 'Please try again.', color: 'error' })
  } finally {
    starting.value = false
  }
}
const actions = [
  { label: 'Content', icon: 'i-lucide-pen-line', to: '/_desk/content' },
  { label: 'Schemas', icon: 'i-lucide-shapes', to: '/_desk/schemas' },
  { label: 'Site', icon: 'i-lucide-panels-top-left', to: '/_desk/site' }
]
</script>

<template>
  <UDashboardPanel id="desk-home">
    <template #header><DeskNavbar title="Overview"><template #actions><UButton to="/" color="neutral" variant="outline" trailing-icon="i-lucide-arrow-up-right">View site</UButton></template></DeskNavbar></template>
    <template #body>
      <div class="mx-auto w-full max-w-6xl space-y-6">
        <nav aria-label="Publishing tools" class="flex flex-wrap gap-2 border-b border-default pb-4">
          <UButton v-for="action in actions" :key="action.to" :to="action.to" :icon="action.icon" color="neutral" variant="ghost">{{ action.label }}</UButton>
        </nav>
        <div class="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section aria-labelledby="desk-collections-heading" class="min-w-0">
            <div class="mb-3 flex items-center justify-between gap-4">
              <h2 id="desk-collections-heading" class="text-base font-semibold text-highlighted">Collections</h2>
              <UButton to="/_desk/schemas/new" icon="i-lucide-plus" color="neutral" variant="outline" size="sm">New schema</UButton>
            </div>
            <div v-if="pending" class="space-y-3" aria-label="Loading collections"><USkeleton v-for="n in 3" :key="n" class="h-12 w-full" /></div>
            <UAlert v-else-if="error" title="Unable to load collections" color="error" variant="subtle"><template #actions><UButton color="error" variant="soft" @click="refresh()">Retry</UButton></template></UAlert>
            <div v-else-if="schemas.length" class="divide-y divide-default">
              <NuxtLink v-for="schema in schemas" :key="schema.schemaKey" :to="`/_desk/content/${schema.schemaKey}`" class="group flex items-center gap-3 py-3 transition-colors hover:bg-elevated/50 focus-visible:outline-primary">
                <UIcon name="i-lucide-files" class="size-5 shrink-0 text-muted" />
                <h3 class="min-w-0 flex-1 truncate text-sm font-medium text-highlighted">{{ schema.title || schema.schemaKey }}</h3>
                <UBadge color="neutral" variant="subtle">v{{ schema.activeVersion }}</UBadge>
                <UIcon name="i-lucide-arrow-right" class="size-4 text-dimmed group-hover:text-primary" />
              </NuxtLink>
            </div>
            <div v-else class="border-y border-dashed border-default py-6 text-center">
              <p class="text-sm text-muted">No collections</p>
              <UButton class="mt-3" variant="soft" icon="i-lucide-plus" :loading="starting" @click="bootstrap">Create Article collection</UButton>
            </div>
          </section>
          <OnboardingWidget />
        </div>
      </div>
    </template>
  </UDashboardPanel>
</template>
