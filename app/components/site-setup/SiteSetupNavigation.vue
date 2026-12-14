<script setup lang="ts">
import { isSiteMenuDynamicItem, SITE_MENU_MAX_CHILDREN, type SiteMenuSource, type SiteMenuChild, GLOBAL_SITE_MENU_ID, SITE_MENU_MAX_ITEMS, isSiteMenuStaticItem, siteMenuDocumentSchema, siteMenuLeafSchema, type SiteMenuDocument } from '~~/shared/site-menu'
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
const grouping = ref<Extract<SiteMenuSource, { type: 'fieldOptions' }>>()
const parent = ref('')
const parentItems = computed(() => [
  { label: 'Top level', value: 'root' },
  ...working.value.items.filter(isSiteMenuStaticItem).map(item => ({ label: item.label, value: 'child:' + item.id }))
])
const targetParent = computed(() => working.value.items.filter(isSiteMenuStaticItem).find(item => 'child:' + item.id === parent.value))
function optionSource(source: Extract<SiteMenuSource, { type: 'fieldOptions' }>) {
  const schema = options.value?.schemas.find(item => item.schemaKey === source.schemaKey)
  const field = schema?.fields.find(item => item.fieldId === source.fieldId && item.kind === 'enum' && item.filterable)
  const label = field ? [schema?.label, field.label].join(' · ') : 'Check the published field'
  return { field, label, count: source.combinedLabel != null ? 1 : source.values?.length ?? field?.enumValues.length ?? 0 }
}
function available(items: SiteMenuChild[], limit: number, editing?: string) {
  const used = items.reduce((sum, item) => {
    if (item.id === editing) return sum
    if (!isSiteMenuDynamicItem(item)) return sum + 1
    return sum + (item.source.type === 'fieldOptions' ? optionSource(item.source).count : item.source.limit)
  }, 0)
  return Math.max(limit - used, 0)
}
const groupCapacity = computed(() => targetParent.value
  ? available(targetParent.value.children, SITE_MENU_MAX_CHILDREN)
  : available(working.value.items, SITE_MENU_MAX_ITEMS))
const canAddGroup = computed(() => {
  if (!grouping.value) return false
  const group = grouping.value
  if (group.combinedLabel != null && (!group.combinedLabel.trim() || !group.values?.length || group.values.length > 10)) return false
  const { field, count } = optionSource(group)
  return Boolean(field && !field.filterIssue && count && count <= groupCapacity.value)
})
function startGroup() {
  const draft = createSiteMenuItemDraft('fieldOptions', crypto.randomUUID(), options.value)
  if (!isSiteMenuDynamicItem(draft) || draft.source.type !== 'fieldOptions') return
  grouping.value = draft.source
  if (!grouping.value.schemaKey) grouping.value.schemaKey = options.value?.schemas[0]?.schemaKey ?? ''
  parent.value = 'root'
}
function addGroup() {
  if (!grouping.value || !canAddGroup.value || disabled.value) return
  const destination = targetParent.value?.children ?? working.value.items
  destination.push({ kind: 'dynamic', id: crypto.randomUUID(), source: grouping.value })
  grouping.value = undefined
  announcement.value = 'Field links added.'
}
const external = reactive({ label: '', url: '' })
const message = ref('')
const announcement = ref('')
const dirty = computed(() => initialized.value && JSON.stringify(working.value) !== baseline.value)
const disabled = computed(() => saving.value || Boolean(error.value) || !initialized.value || menu.value?.malformedStoredValue === true)
const full = computed(() => working.value.items.some(item => isSiteMenuDynamicItem(item) && item.source.type === 'fieldOptions')
  ? !available(working.value.items, SITE_MENU_MAX_ITEMS)
  : working.value.items.length >= SITE_MENU_MAX_ITEMS)
const choices = computed(() => menuDestinationChoices(options.value ?? { schemas: [], pages: [] }))
useUnsavedNavigationGuard(dirty)
watch(dirty, value => emit('dirty', value))
watch(saving, value => emit('busy', value))

function reset() {
  grouping.value = undefined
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
    toast.add({ title: 'Navigation saved', color: 'success' })
  } catch (error: any) {
    message.value = error?.data?.data?.issues?.[0]?.message || error?.data?.statusMessage || 'Navigation could not be saved. Your changes are still here. Try again.'
  }
}
</script>

<template>
  <section aria-labelledby="site-navigation-heading" class="space-y-4">
    <h2 id="site-navigation-heading" tabindex="-1" :class="menuId === GLOBAL_SITE_MENU_ID ? 'sr-only' : 'text-sm font-semibold text-highlighted'">{{ menu?.name || 'Main navigation' }}</h2>
    <UAlert v-if="error || !menu" title="Navigation could not be loaded" description="Try again before editing your saved menu." color="error" variant="subtle">
      <template #actions><UButton color="neutral" variant="outline" @click="refresh()">Try again</UButton></template>
    </UAlert>
    <template v-else>
      <UAlert v-if="menu.malformedStoredValue" title="This menu needs repair" description="Open advanced menus to review the saved links before replacing them." color="warning" variant="subtle" />
      <UFormField label="Add a page or collection">
        <USelectMenu v-model="selectedDestination" :items="choices" value-key="value" :search-input="{ placeholder: 'Search pages and collections…' }" placeholder="Choose from your CMS…" icon="i-lucide-plus" :loading="optionsPending" :disabled="disabled || full || Boolean(optionsError)" class="w-full" @update:model-value="addDestination" />
      </UFormField>
      <UButton v-if="!grouping" variant="outline" color="neutral" icon="i-lucide-list-filter" :disabled="disabled || !options?.schemas.length" @click="startGroup">Group by field</UButton>
      <section v-else class="space-y-3 border-y border-default py-3">
        <SiteMenuFieldOptions v-model="grouping" :options="options" :capacity="groupCapacity" />
        <UFormField label="Placement">
          <USelect v-model="parent" :items="parentItems" class="w-full" />
        </UFormField>
        <div class="flex gap-2">
          <UButton :disabled="!canAddGroup || disabled" @click="addGroup">{{ grouping.combinedLabel != null ? 'Add link' : 'Add links' }}</UButton>
          <UButton variant="ghost" color="neutral" @click="grouping = undefined">Cancel</UButton>
        </div>
      </section>
      <UAlert v-if="optionsError" title="CMS destinations could not be loaded" color="error" variant="subtle"><template #actions><UButton color="neutral" variant="outline" @click="refreshOptions()">Try again</UButton></template></UAlert>
      <p v-if="options && !options.schemas.length && !options.pages.length" class="text-sm text-muted">Publish a <NuxtLink to="/_desk/pages" class="text-primary underline">page</NuxtLink> or make a collection public to add it here.</p>
      <div v-if="!working.items.length" class="border-y border-dashed border-default py-5 text-center">
        <p class="text-sm text-muted">No links yet</p>
      </div>
      <ol v-else class="divide-y divide-default" aria-label="Main navigation links">
        <li v-for="(item, index) in working.items" :key="item.id" class="flex flex-wrap items-center gap-3 py-3">
          <div class="grid min-w-0 flex-1 basis-40 gap-2 sm:grid-cols-2">
            <UInput v-if="isSiteMenuStaticItem(item)" v-model="item.label" :aria-label="`Menu label ${index + 1}`" :disabled="disabled" maxlength="80" class="w-full" />
            <p v-else class="text-sm font-medium text-highlighted">Automatic links</p>
            <template v-if="isSiteMenuStaticItem(item)">
              <UInput v-if="item.destination.type === 'external'" v-model="item.destination.url" :aria-label="`Website URL for link ${index + 1}`" :disabled="disabled" class="w-full" />
              <USelectMenu v-else :model-value="menuDestinationValue(item.destination)" :items="choices" value-key="value" :aria-label="`Destination for link ${index + 1}`" placeholder="Page or collection" :disabled="disabled || optionsPending || Boolean(optionsError)" class="w-full" @update:model-value="changeDestination(index, $event)" />
              <p v-if="item.children.length" class="text-xs text-muted sm:col-span-2">{{ item.children.length }} sublinks</p>
            </template>
            <p v-else-if="item.source.type === 'fieldOptions'" class="text-xs text-muted">{{ optionSource(item.source).label }}</p>
            <p v-else class="text-xs text-muted">{{ menuItemDestinationLabel(item, options) }}</p>
          </div>
          <div class="flex items-center gap-0.5">
            <UButton icon="i-lucide-arrow-up" color="neutral" variant="ghost" :aria-label="`Move link ${index + 1} up`" :disabled="disabled || index === 0" @click="move(index, -1)" />
            <UButton icon="i-lucide-arrow-down" color="neutral" variant="ghost" :aria-label="`Move link ${index + 1} down`" :disabled="disabled || index === working.items.length - 1" @click="move(index, 1)" />
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" :aria-label="`Remove link ${index + 1}`" :disabled="disabled" @click="working.items.splice(index, 1)" />
          </div>
          <details v-if="isSiteMenuDynamicItem(item) && item.source.type === 'fieldOptions'" class="w-full">
            <summary class="cursor-pointer text-sm text-muted">Edit field links</summary>
            <SiteMenuFieldOptions v-model="item.source" :options="options" :capacity="available(working.items, SITE_MENU_MAX_ITEMS, item.id)" class="mt-2" />
          </details>
          <template v-if="isSiteMenuStaticItem(item)">
            <template v-for="(child, childIndex) in item.children" :key="child.id">
              <details v-if="isSiteMenuDynamicItem(child) && child.source.type === 'fieldOptions'" class="w-full border-l border-default pl-3">
                <summary class="cursor-pointer text-sm text-muted">Edit grouped sublinks</summary>
                <SiteMenuFieldOptions v-model="child.source" :options="options" :capacity="available(item.children, SITE_MENU_MAX_CHILDREN, child.id)" class="mt-2" />
                <UButton variant="link" color="error" size="sm" @click="item.children.splice(childIndex, 1)">Remove sublinks</UButton>
              </details>
            </template>
          </template>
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
        <span class="text-sm text-muted" aria-live="polite">{{ dirty ? 'Unsaved changes' : '' }}</span>
        <div class="flex gap-2"><UButton v-if="dirty" color="neutral" variant="ghost" :disabled="saving" @click="reset">Discard</UButton><UButton icon="i-lucide-save" :loading="saving" :disabled="disabled || !dirty" @click="save">Save navigation</UButton></div>
      </div>
      <UButton :to="`/_desk/site/menus/${menuId}`" icon="i-lucide-list-tree" color="neutral" variant="link" size="sm">Advanced menus</UButton>
      <span class="sr-only" role="status">{{ announcement }}</span>
    </template>
  </section>
</template>
