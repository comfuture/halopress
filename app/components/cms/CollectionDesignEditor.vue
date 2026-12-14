<script setup lang="ts">
import type { SchemaPresentation } from '~/utils/schema-presentation-settings'
import type { SchemaSearchField } from '~/utils/schema-search-configuration'
import { resolveCollectionDesign, type CollectionDesign, type CollectionFeed } from '~~/shared/collection-design'
import { collectionHref } from '~~/shared/collection-filters'

const props = defineProps<{ schemaKey: string }>()
const model = defineModel<SchemaPresentation>({ required: true })
const fields = defineModel<SchemaSearchField[]>('fields', { required: true })
const enums = computed(() => fields.value.filter(field => !field.system && field.kind === 'enum'))
const targets = computed(() => enums.value.filter(field => field.search?.filterable).flatMap(field =>
  (field.enumValues ?? []).map(option => ({
    label: (field.title || field.key) + ' · ' + option.label,
    value: JSON.stringify([field.id, option.value]),
    fieldId: field.id, option: option.value, key: field.key
  }))
))
const selected = ref('default')
const target = computed(() => targets.value.find(item => item.value === selected.value))
const settings = computed(() => model.value.collectionDesigns ?? { defaults: {}, overrides: [] })
const design = computed(() => ({
  template: model.value.collectionTemplate,
  ...resolveCollectionDesign(settings.value, target.value?.fieldId, target.value?.option)
}))
const override = computed(() => settings.value.overrides.find(item => item.fieldId === target.value?.fieldId && item.value === target.value?.option))
const sectionDestination = computed(() => ({
  path: '/_desk/pages/new',
  query: {
    collection: props.schemaKey,
    field: target.value?.fieldId,
    option: target.value?.option,
    heading: design.value.heading || target.value?.label || props.schemaKey,
    display: design.value.template === 'catalog-grid' ? 'cards' : design.value.template,
    order: design.value.order,
    limit: Math.min(24, design.value.pageSize ?? 20)
  }
}))
const selection = computed(() => target.value ? { [target.value.key]: [target.value.option] } : {})
const href = computed(() => collectionHref(props.schemaKey, selection.value))
const previewUrl = computed(() => '/api/delivery/collection' + collectionHref(props.schemaKey, selection.value, {
  pageSize: String(design.value.pageSize ?? 20), order: design.value.order ?? 'desc'
}))
const wide = ref(true)
const preview = ref(false)
const { data, pending, error, execute } = useFetch<CollectionFeed>(previewUrl, { immediate: false, watch: false })
const templates = [
  { label: 'List', value: 'list' }, { label: 'Blog excerpts', value: 'blog' },
  { label: 'Cards', value: 'cards' }, { label: 'Catalog grid', value: 'catalog-grid' }
]
function change(patch?: CollectionDesign) {
  const { defaults, overrides } = settings.value
  const keep = overrides.filter(item => item !== override.value)
  if (target.value && patch) {
    keep.push({ fieldId: target.value.fieldId, value: target.value.option, design: { ...override.value?.design, ...patch } })
  }
  model.value = { ...model.value, collectionDesigns: {
    defaults: target.value ? defaults : { ...defaults, ...patch }, overrides: keep
  } }
}
function enable(fieldId: string) {
  fields.value = fields.value.map(field => field.id === fieldId
    ? { ...field, search: { ...field.search, mode: 'exact_set', filterable: true } }
    : field)
}
function togglePreview() {
  preview.value = !preview.value
  if (preview.value) execute()
}
watch(previewUrl, () => {
  if (preview.value) execute()
})
</script>

<template>
  <section id="collection-design" class="space-y-4">
    <h2 class="text-sm font-semibold text-highlighted">Automatic lists</h2>
    <div v-for="field in enums.filter(field => !field.search?.filterable || field.search.mode === 'off')" :key="field.id" class="flex items-center gap-3">
      <span class="text-sm">{{ field.title || field.key }}</span>
      <UButton size="xs" color="neutral" variant="outline" @click="enable(field.id)">Enable filtering</UButton>
    </div>
    <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <UFormField label="Apply to" class="sm:col-span-2">
        <USelectMenu v-model="selected" value-key="value" :items="[{ label: 'All lists', value: 'default' }, ...targets]" class="w-full" />
      </UFormField>
      <UFormField label="Heading" class="sm:col-span-2">
        <UInput :model-value="design.heading || ''" placeholder="Automatic" maxlength="120" class="w-full" @update:model-value="change({ heading: String($event) })" />
      </UFormField>
      <UFormField v-if="target" label="List style">
        <USelect :model-value="design.template" :items="templates" class="w-full" @update:model-value="change({ template: $event as CollectionDesign['template'] })" />
      </UFormField>
      <UFormField label="Order">
        <USelect :model-value="design.order || 'desc'" :items="[{ label: 'Newest first', value: 'desc' }, { label: 'Oldest first', value: 'asc' }]" class="w-full" @update:model-value="change({ order: $event as 'asc' | 'desc' })" />
      </UFormField>
      <UFormField label="Items per page">
        <UInputNumber :model-value="design.pageSize ?? 20" :min="1" :max="50" class="w-full" @update:model-value="change({ pageSize: $event })" />
      </UFormField>
    </div>
    <div class="flex flex-wrap items-center gap-4">
      <USwitch label="Thumbnail" :model-value="design.image !== false" @update:model-value="change({ image: $event })" />
      <USwitch label="Summary" :model-value="design.summary !== false" @update:model-value="change({ summary: $event })" />
      <USwitch label="Date" :model-value="design.date === true" @update:model-value="change({ date: $event })" />
      <UButton v-if="override" variant="link" @click="change()">Use shared design</UButton>
    </div>
    <div class="flex flex-wrap items-center gap-3">
      <UButton color="neutral" variant="outline" size="sm" @click="togglePreview">{{ preview ? 'Hide preview' : 'Preview' }}</UButton>
      <UButton v-if="preview" color="neutral" variant="ghost" size="sm" @click="wide = !wide">{{ wide ? 'Mobile' : 'Desktop' }}</UButton>
      <UButton :to="sectionDestination" target="_blank" icon="i-lucide-file-plus" color="neutral" variant="ghost" size="sm">Create section from this list</UButton>
      <a class="truncate text-sm text-muted underline" :href="href" target="_blank" rel="noopener noreferrer">{{ href }}</a>
    </div>
    <div v-if="preview" class="@container mx-auto border-y border-default py-6" :class="wide ? 'w-full' : 'max-w-[390px]'">
      <p v-if="pending" role="status">Loading…</p>
      <p v-else-if="error?.statusCode === 409" role="alert" class="text-warning">Migrate older entries to the current Schema and republish them before using this filter, or unpublish incompatible entries.</p>
      <p v-else-if="error || !data" role="status">Publish this selection to preview matching entries.</p>
      <template v-else>
        <h3 class="mb-4 text-2xl font-semibold">{{ design.heading || data.heading }}</h3>
        <PublicContentCollectionRenderer :items="data.items.slice(0, design.pageSize ?? 20)" :design="design" />
      </template>
    </div>
  </section>
</template>
