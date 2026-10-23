<script setup lang="ts">
import { GLOBAL_SITE_MENU_ID, SITE_MENU_MAX_ITEMS, isSiteMenuStaticItem, siteMenuDocumentSchema, siteMenuLeafSchema, type SiteMenuDocument } from '~~/shared/site-menu'
import { menuDestinationChoices, menuDestinationValue, menuItemDestinationLabel } from '~/utils/site-setup'

const props = withDefaults(defineProps<{ menuId?: string }>(), { menuId: GLOBAL_SITE_MENU_ID })
const emit = defineEmits<{ saved: [], dirty: [dirty: boolean], busy: [busy: boolean] }>()
const toast = useToast()
const { data, error, refresh, saving, saveMenu } = await useSiteMenusEditor()
const { data: options, pending: optionsPending, error: optionsError, refresh: refreshOptions } = useSiteMenuSourceOptions()
const menu = computed(() => data.value?.items.find(item => item.id === props.menuId))
const working = ref<SiteMenuDocument>({ version: 1, items: [] })
const baseline = ref('')
const initialized = ref(false)
const selectedDestination = ref<string>()
const external = reactive({ label: '', url: '' })
const message = ref('')
const announcement = ref('')
const dirty = computed(() => initialized.value && JSON.stringify(working.value) !== baseline.value)
const disabled = computed(() => saving.value || Boolean(error.value) || !initialized.value || menu.value?.malformedStoredValue === true)
const full = computed(() => working.value.items.length >= SITE_MENU_MAX_ITEMS)
const choices = computed(() => menuDestinationChoices(options.value ?? { schemas: [], pages: [] }))
useUnsavedNavigationGuard(dirty)
watch(dirty, value => emit('dirty', value))
watch(saving, value => emit('busy', value))

function reset() {
  if (!menu.value) return
  working.value = structuredClone(menu.value.document)
  baseline.value = JSON.stringify(working.value)
  initialized.value = true
  message.value = ''
}
watch(menu, () => {
  if (!dirty.value) reset()
}, { immediate: true })

function addDestination(value: string | undefined) {
  if (!value || disabled.value || full.value) return
  const choice = choices.value.find(item => item.value === value)
  if (!choice) return
  working.value.items.push({ id: crypto.randomUUID(), label: choice.label.slice(0, 80), destination: structuredClone(choice.destination), children: [] })
  announcement.value = `${choice.label} added to navigation.`
  nextTick(() => {
    selectedDestination.value = undefined
  })
}

function changeDestination(index: number, value: string | undefined) {
  const item = working.value.items[index]
  const choice = choices.value.find(choice => choice.value === value)
  if (!item || !choice || !isSiteMenuStaticItem(item) || disabled.value) return
  item.destination = structuredClone(choice.destination)
}

function addExternal() {
  if (disabled.value || full.value) return
  const parsed = siteMenuLeafSchema.safeParse({ id: crypto.randomUUID(), label: external.label, destination: { type: 'external', url: external.url, newWindow: false } })
  if (!parsed.success) {
    message.value = parsed.error.issues[0]?.message || 'Enter a name and a valid URL.'
    return
  }
  working.value.items.push({ ...parsed.data, children: [] })
  external.label = ''
  external.url = ''
  message.value = ''
  announcement.value = `${parsed.data.label} added to navigation.`
}

function move(index: number, direction: -1 | 1) {
  const target = index + direction
  if (disabled.value || target < 0 || target >= working.value.items.length) return
  const items = working.value.items
  ;[items[index], items[target]] = [items[target]!, items[index]!]
  announcement.value = `Moved to position ${target + 1} of ${items.length}.`
}

async function save() {
  if (disabled.value || !dirty.value || !menu.value) return
  message.value = ''
  const parsed = siteMenuDocumentSchema.safeParse(working.value)
  if (!parsed.success) {
    message.value = parsed.error.issues[0]?.message || 'Check your navigation links.'
    return
  }
  try {
    await saveMenu(menu.value.id, { name: menu.value.name, document: parsed.data })
    reset()
    emit('saved')
    toast.add({ title: 'Navigation saved', description: 'Your links are now available on the site.', color: 'success' })
  } catch (error: any) {
    message.value = error?.data?.statusMessage || 'Navigation could not be saved. Your changes are still here. Try again.'
  }
}
</script>

<template>
  <section aria-labelledby="site-navigation-heading" class="space-y-4">
    <div class="flex items-start gap-3">
      <UIcon name="i-lucide-menu" class="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" />
      <div><h2 id="site-navigation-heading" tabindex="-1" class="text-lg font-semibold text-highlighted">{{ menuId === GLOBAL_SITE_MENU_ID ? 'Main navigation' : menu?.name || 'Navigation' }}</h2><p class="mt-1 text-sm text-muted">These links appear wherever this navigation is placed in your layout.</p></div>
    </div>
    <UAlert v-if="error || !menu" title="Navigation could not be loaded" description="Try again before editing your saved menu." color="error" variant="subtle">
      <template #actions><UButton color="neutral" variant="outline" @click="refresh()">Try again</UButton></template>
    </UAlert>
    <template v-else>
      <UAlert v-if="menu.malformedStoredValue" title="This menu needs repair" description="Open advanced menus to review the saved links before replacing them." color="warning" variant="subtle" />
      <UFormField label="Add a page or collection" description="Only published pages and public collections are listed.">
        <USelectMenu v-model="selectedDestination" :items="choices" value-key="value" :search-input="{ placeholder: 'Search pages and collections…' }" placeholder="Choose from your CMS…" icon="i-lucide-plus" :loading="optionsPending" :disabled="disabled || full || Boolean(optionsError)" class="w-full" @update:model-value="addDestination" />
      </UFormField>
      <UAlert v-if="optionsError" title="CMS destinations could not be loaded" color="error" variant="subtle"><template #actions><UButton color="neutral" variant="outline" @click="refreshOptions()">Try again</UButton></template></UAlert>
      <p v-if="options && !options.schemas.length && !options.pages.length" class="text-sm text-muted">Publish a <NuxtLink to="/_desk/pages" class="text-primary underline">page</NuxtLink> or make a collection public to add it here.</p>
      <div v-if="!working.items.length" class="border-y border-dashed border-default py-5 text-center">
        <UIcon name="i-lucide-menu" class="mb-2 size-6 text-dimmed" /><p class="font-medium text-highlighted">Where should readers go?</p><p class="mt-1 text-sm text-muted">Add your first collection or page above.</p>
      </div>
      <ol v-else class="divide-y divide-default" aria-label="Main navigation links">
        <li v-for="(item, index) in working.items" :key="item.id" class="flex flex-wrap items-center gap-3 py-3">
          <div class="min-w-0 flex-1 basis-40">
            <UInput v-if="isSiteMenuStaticItem(item)" v-model="item.label" :aria-label="`Menu label ${index + 1}`" :disabled="disabled" maxlength="80" class="w-full" />
            <p v-else class="text-sm font-medium text-highlighted">Automatic links</p>
            <p class="mt-1.5 break-all text-xs text-muted">{{ menuItemDestinationLabel(item, options) }}<span v-if="isSiteMenuStaticItem(item) && item.children.length"> · {{ item.children.length }} sublinks preserved</span></p>
            <details v-if="isSiteMenuStaticItem(item)" class="mt-2 text-xs">
              <summary class="cursor-pointer text-primary">Change destination</summary>
              <UInput v-if="item.destination.type === 'external'" v-model="item.destination.url" :aria-label="`Website URL for link ${index + 1}`" :disabled="disabled" class="mt-2 w-full" />
              <UFormField :label="`Destination for link ${index + 1}`" class="mt-2">
                <USelectMenu :model-value="menuDestinationValue(item.destination)" :items="choices" value-key="value" placeholder="Choose another page or collection" :disabled="disabled || optionsPending || Boolean(optionsError)" class="w-full" @update:model-value="changeDestination(index, $event)" />
              </UFormField>
            </details>
          </div>
          <div class="flex items-center gap-0.5">
            <UButton icon="i-lucide-arrow-up" color="neutral" variant="ghost" :aria-label="`Move link ${index + 1} up`" :disabled="disabled || index === 0" @click="move(index, -1)" />
            <UButton icon="i-lucide-arrow-down" color="neutral" variant="ghost" :aria-label="`Move link ${index + 1} down`" :disabled="disabled || index === working.items.length - 1" @click="move(index, 1)" />
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" :aria-label="`Remove link ${index + 1}`" :disabled="disabled" @click="working.items.splice(index, 1)" />
          </div>
        </li>
      </ol>
      <p v-if="full" class="text-sm text-muted">All {{ SITE_MENU_MAX_ITEMS }} navigation positions are in use. Use submenus in the advanced editor for more links.</p>
      <details class="text-sm">
        <summary class="cursor-pointer font-medium text-muted">Add an external link</summary>
        <form class="mt-3 grid gap-3 sm:grid-cols-2" @submit.prevent="addExternal">
          <UFormField label="Link name"><UInput v-model="external.label" placeholder="Contact" required maxlength="80" :disabled="disabled || full" class="w-full" /></UFormField>
          <UFormField label="Website URL"><UInput v-model="external.url" placeholder="https://example.com" type="url" required :disabled="disabled || full" class="w-full" /></UFormField>
          <UButton type="submit" color="neutral" variant="outline" icon="i-lucide-plus" :disabled="disabled || full" class="justify-self-start">Add link</UButton>
        </form>
      </details>
      <UAlert v-if="message" :title="message" color="error" variant="subtle" />
      <div class="flex flex-wrap items-center justify-between gap-3 border-t border-default pt-4">
        <span class="text-sm text-muted" aria-live="polite">{{ dirty ? 'Unsaved changes' : `${working.items.length} navigation links` }}</span>
        <div class="flex gap-2"><UButton v-if="dirty" color="neutral" variant="ghost" :disabled="saving" @click="reset">Discard</UButton><UButton icon="i-lucide-save" :loading="saving" :disabled="disabled || !dirty" @click="save">Save navigation</UButton></div>
      </div>
      <p class="text-xs text-muted">Need submenus or automatic links? <NuxtLink :to="`/_desk/site/menus/${menuId}`" class="font-medium text-primary underline underline-offset-2">Open advanced menus</NuxtLink></p>
      <span class="sr-only" role="status">{{ announcement }}</span>
    </template>
  </section>
</template>
