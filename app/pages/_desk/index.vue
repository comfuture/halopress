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
  { title: 'Shape your content', description: 'Create a schema that fits your stories. Evolve it with clear, published versions.', icon: 'i-lucide-shapes', to: '/_desk/schemas', label: 'Manage schemas' },
  { title: 'Write. Refine. Publish.', description: 'Keep a working draft, preview your changes, and publish when it is ready.', icon: 'i-lucide-pen-line', to: '/_desk/content', label: 'Open content' },
  { title: 'Make it yours', description: 'Give your publication a name, a home, and a look that feels like you.', icon: 'i-lucide-panels-top-left', to: '/_desk/site/general', label: 'Set up your site' }
]
</script>

<template>
  <UDashboardPanel id="desk-home">
    <template #header><DeskNavbar title="Overview" description="Your publishing workspace."><template #actions><UButton to="/" color="neutral" variant="outline" trailing-icon="i-lucide-arrow-up-right">View site</UButton></template></DeskNavbar></template>
    <template #body>
      <div class="mx-auto w-full max-w-6xl space-y-10 py-3 sm:py-6">
        <section class="relative overflow-hidden rounded-2xl border border-default bg-default">
          <AppBrandArtwork class="absolute inset-y-0 right-0 hidden h-full w-2/5 object-cover opacity-30 sm:block" />
          <div class="relative max-w-2xl p-6 sm:p-10">
            <AppLogo class="mb-8 h-6 w-auto" />
            <p class="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-primary">A little structure. Endless possibilities.</p>
            <h2 class="text-3xl font-semibold tracking-tight text-highlighted sm:text-4xl">Good stories start here.</h2>
            <p class="mt-4 max-w-lg text-base leading-relaxed text-muted">A place to shape your ideas, work on the details, and share something worth reading.</p>
            <UButton to="/_desk/content" class="mt-6" icon="i-lucide-pen-line">Continue writing</UButton>
          </div>
        </section>
        <section aria-label="Publishing workflow" class="grid gap-4 md:grid-cols-3">
          <UPageCard v-for="(action, index) in actions" :key="action.to" :title="action.title" :description="action.description" :icon="action.icon" :to="action.to" variant="outline" :ui="{ container: 'p-6 sm:p-6', description: 'leading-relaxed' }">
            <template #footer><span class="flex items-center justify-between text-xs text-muted"><span>0{{ index + 1 }} / {{ action.label }}</span><UIcon name="i-lucide-arrow-right" class="size-4" /></span></template>
          </UPageCard>
        </section>
        <div class="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section aria-labelledby="desk-collections-heading" class="min-w-0">
            <div class="mb-5 flex items-center justify-between gap-4">
              <div><h2 id="desk-collections-heading" class="text-lg font-semibold text-highlighted">Your collections</h2><p class="mt-1 text-sm text-muted">Pick up where you left off.</p></div>
              <UButton to="/_desk/schemas/new" icon="i-lucide-plus" color="neutral" variant="outline" size="sm">New schema</UButton>
            </div>
            <div v-if="pending" class="space-y-3" aria-label="Loading collections"><USkeleton v-for="n in 3" :key="n" class="h-20 w-full rounded-xl" /></div>
            <UAlert v-else-if="error" title="Unable to load collections" description="Please try again." color="error" variant="subtle"><template #actions><UButton color="error" variant="soft" @click="refresh()">Retry</UButton></template></UAlert>
            <div v-else-if="schemas.length" class="divide-y divide-default rounded-xl border border-default">
              <NuxtLink v-for="schema in schemas" :key="schema.schemaKey" :to="`/_desk/content/${schema.schemaKey}`" class="group flex items-center gap-4 p-5 transition-colors hover:bg-elevated/50 focus-visible:outline-primary">
                <span class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><UIcon name="i-lucide-files" class="size-5" /></span>
                <div class="min-w-0 flex-1"><h3 class="truncate text-sm font-semibold text-highlighted">{{ schema.title || schema.schemaKey }}</h3><p class="mt-1 text-xs text-muted">{{ schema.schemaKey }} · Version {{ schema.activeVersion }}</p></div>
                <UIcon name="i-lucide-arrow-right" class="size-4 text-dimmed group-hover:text-primary" />
              </NuxtLink>
            </div>
            <div v-else class="rounded-xl border border-dashed border-default p-8 text-center"><UIcon name="i-lucide-sprout" class="mb-4 size-8 text-primary" /><h3 class="font-medium text-highlighted">Room for your first idea.</h3><p class="mt-2 text-sm text-muted">Start with an Article collection, or create your own schema.</p><UButton class="mt-5" variant="soft" :loading="starting" @click="bootstrap">Use starter Article</UButton></div>
          </section>
          <OnboardingWidget />
        </div>
      </div>
    </template>
  </UDashboardPanel>
</template>
