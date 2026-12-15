<script setup lang="ts">
import { routeVariableName } from '~~/shared/public-routing'
import PageVariablePicker from '~/components/page-editor/PageVariablePicker.vue'
import { contentListSchema, MAX_FEED_OFFSET, type ContentList } from '~~/shared/content-list'

const props = defineProps<{ list: ContentList }>()
const emit = defineEmits<{ change: [list: ContentList], follow: [] }>()
const preview = computed(() => props.list.display === 'preview')
const draft = ref<ContentList>(contentListSchema.parse(props.list))
const { data, pending, error, refresh } = useSiteMenuSourceOptions()
const schemas = computed(() => data.value?.schemas.map(schema => ({ label: schema.label, value: schema.schemaKey })) ?? [])
const pages = computed(() => data.value?.pages.map(page => ({ label: page.title, value: page.id })) ?? [])
const fields = computed(() => data.value?.schemas.find(schema => schema.schemaKey === draft.value.schemaKey)?.fields
  .filter(field => field.kind === 'enum' && field.filterable && field.enumValues.length) ?? [])
const remaining = computed(() => fields.value.filter(field => !draft.value.filters.some(filter => filter.fieldId === field.fieldId)))
const missingOptions = [
  { value: 'empty', label: 'Show no results' },
  { value: 'skip', label: 'Skip this filter' },
  { value: 'defaults', label: 'Use default values' }
]
const displays = [{ label: 'List', value: 'list' }, { label: 'Blog', value: 'blog' }, { label: 'Cards', value: 'cards' }]
const navigation = [{ label: 'More link', value: 'more' }, { label: 'Pagination', value: 'pages' }, { label: 'None', value: 'none' }]
const moreTarget = computed({
  get: () => draft.value.morePageId || ':collection',
  set: (value: string) => {
    draft.value.morePageId = value === ':collection' ? '' : value
  }
})
const validation = computed(() => contentListSchema.safeParse(draft.value))

// Keep incomplete inputs local. Valid edits use the same undo history as other
// blocks. Undo, redo and external document replacements refresh the controls.
watch(() => props.list, (list) => {
  if (JSON.stringify(validation.value.data) !== JSON.stringify(list)) draft.value = contentListSchema.parse(list)
})
watch(validation, (result) => {
  if (result.success && JSON.stringify(result.data) !== JSON.stringify(props.list)) emit('change', result.data)
})

function addFilter(id: string) {
  const field = fields.value.find(item => item.fieldId === id)
  if (field) draft.value.filters.push({ fieldId: id, values: [field.enumValues[0]!.value] })
}

function filterKey(id: string) {
  const key = field(id)?.fieldKey
  return key && routeVariableName.test(key) ? key : 'filter'
}

function filterChoices(id: string, index: number) {
  const key = filterKey(id)
  const options = field(id)?.enumValues ?? []
  // Keep this action separate from stored enum values, including values that
  // happen to look like a template token.
  let value = '{{' + key + '}}'
  while (options.some(option => option.value === value)) value += ' '
  return [[{
    label: 'Use {{' + key + '}}',
    icon: 'i-lucide-braces',
    value,
    onSelect(event: Event) {
      event.preventDefault()
      bindFilter(index, key)
    }
  }], options]
}

function bindFilter(index: number, variable?: string) {
  const current = draft.value.filters[index]!
  if (variable) {
    draft.value.filters[index] = { ...current, values: [], variable }
  } else {
    const values = Array.isArray(current.fallback) && current.fallback.length
      ? current.fallback
      : [field(current.fieldId)?.enumValues[0]?.value ?? '']
    draft.value.filters[index] = { fieldId: current.fieldId, values }
  }
}

function setMissing(filter: ContentList['filters'][number], mode: string) {
  if (mode === 'defaults') filter.fallback = [field(filter.fieldId)?.enumValues[0]?.value ?? '']
  else if (mode === 'skip') filter.fallback = 'skip'
  else delete filter.fallback
}

function field(id: string) {
  return fields.value.find(item => item.fieldId === id)
}

</script>

<template>
  <p v-if="pending" role="status">Loading sources…</p>
  <UButton v-else-if="error" label="Retry loading sources" @click="refresh()" />
  <div v-else class="min-w-0 space-y-3">
    <UFormField label="Collection">
      <USelectMenu
        v-model="draft.schemaKey" :items="schemas" value-key="value" class="w-full"
        @update:model-value="draft.filters = []"
      />
    </UFormField>
    <UFormField label="Heading">
      <div class="flex gap-1">
        <UInput v-model="draft.heading" class="min-w-0 flex-1" placeholder="Optional" :maxlength="120" />
        <PageVariablePicker label="Insert heading variable" @select="draft.heading += '{{' + $event + '}}'" />
      </div>
    </UFormField>
    <div v-for="(filter, index) in draft.filters" :key="filter.fieldId" class="space-y-2">
      <div class="flex items-end gap-1">
        <UFormField :label="field(filter.fieldId)?.label || 'Unavailable field'" class="min-w-0 grow">
          <template #hint>
            <UButton
              size="xs" variant="link" class="p-0"
              :icon="filter.variable ? 'i-lucide-list-checks' : 'i-lucide-braces'"
              :label="filter.variable ? 'Fixed values' : 'Variable'"
              @click="bindFilter(index, filter.variable ? undefined : filterKey(filter.fieldId))"
            />
          </template>
          <PageVariablePicker
            v-if="filter.variable" :label="'{{' + filter.variable + '}}'" :suggestion="filterKey(filter.fieldId)"
            @select="bindFilter(index, $event)"
          />
          <USelectMenu
            v-else v-model="filter.values" multiple :items="filterChoices(filter.fieldId, index)" value-key="value" class="w-full"
          />
        </UFormField>
        <UButton color="neutral" variant="ghost" icon="i-lucide-x" aria-label="Remove filter" @click="draft.filters.splice(index, 1)" />
      </div>
      <template v-if="filter.variable">
        <UFormField label="When missing">
          <USelect
            :model-value="Array.isArray(filter.fallback) ? 'defaults' : filter.fallback ?? 'empty'"
            :items="missingOptions" class="w-full" @update:model-value="setMissing(filter, $event)"
          />
        </UFormField>
        <UFormField v-if="Array.isArray(filter.fallback)" label="Default values">
          <USelectMenu
            v-model="filter.fallback" multiple :items="field(filter.fieldId)?.enumValues" value-key="value" class="w-full"
          />
        </UFormField>
      </template>
    </div>
    <USelectMenu
      v-if="remaining.length && draft.filters.length < 4" :model-value="undefined"
      placeholder="Add filter" aria-label="Add filter" :items="remaining" value-key="fieldId" class="w-full"
      @update:model-value="addFilter"
    />
    <div class="grid grid-cols-2 gap-2">
      <UFormField label="Order"><USelect v-model="draft.order" :items="[{label: 'Newest', value: 'desc'}, {label: 'Oldest', value: 'asc'}]" class="w-full" /></UFormField>
      <UFormField label="Offset"><UInput v-model.number="draft.skip" type="number" class="w-full" :min="0" :max="MAX_FEED_OFFSET" /></UFormField>
      <UFormField v-if="!preview" label="Display"><USelect v-model="draft.display" :items="displays" class="w-full" /></UFormField>
      <UFormField v-if="!preview" label="Stories"><UInput v-model.number="draft.limit" type="number" class="w-full" :min="1" :max="24" /></UFormField>
    </div>
    <UButton
      v-if="preview" block color="neutral" variant="outline" icon="i-lucide-list-plus" label="Add following list"
      :disabled="!validation.success || draft.skip >= MAX_FEED_OFFSET" @click="emit('follow')"
    />
    <UFormField v-else label="Navigation">
      <USelect v-model="draft.navigation" :items="navigation" class="w-full" @update:model-value="draft.morePageId = ''" />
    </UFormField>
    <UFormField v-if="draft.navigation === 'more'" label="More destination">
      <USelectMenu v-model="moreTarget" :items="[{ label: 'Matching collection', value: ':collection' }, ...pages]" value-key="value" class="w-full" />
    </UFormField>
    <div v-for="(slot, i) in draft.placements" :key="slot.id" class="flex items-center justify-between gap-2 text-sm">
      <span>{{ slot.kind === 'page' ? 'Page' : slot.kind === 'banner' ? 'Banner' : 'Text' }} after story {{ slot.after }}</span>
      <UButton color="neutral" variant="ghost" icon="i-lucide-trash" :aria-label="'Remove ' + slot.kind + ' after story ' + slot.after" @click="draft.placements.splice(i, 1)" />
    </div>
    <p v-if="!validation.success" role="alert" class="text-sm text-warning">
      {{ draft.placements.some(item => item.after > draft.limit) ? 'Increase the story count or remove the insert beyond the end.' : 'Check the selected filters and numbers to apply changes.' }}
    </p>
  </div>
</template>
