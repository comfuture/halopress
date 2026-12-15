<script setup lang="ts">
import {
  buildSchemaPresentationPreset,
  schemaPresentationPresetReplacements,
  type SchemaPresentation,
  type SchemaPresentationField
} from '~/utils/schema-presentation-settings'

const props = defineProps<{
  modelValue: SchemaPresentation
  fields: SchemaPresentationField[]
  schemaKey: string
  publishedPresentation?: SchemaPresentation | null
  publishedVersion?: number | null
  draftDiffersFromPublished?: boolean
}>()

const emit = defineEmits<{
  (event: 'update:modelValue', value: SchemaPresentation): void
}>()

const { confirm } = useConfirmDialog()

const presetOptions = [
  {
    label: 'Generic',
    value: 'generic'
  },
  {
    label: 'Article',
    value: 'article'
  },
  {
    label: 'Catalog',
    value: 'catalog'
  }
]

const collectionOptions = [
  { label: 'List', value: 'list' },
  { label: 'Cards', value: 'cards' },
  { label: 'Blog excerpts', value: 'blog' },
  { label: 'Catalog grid', value: 'catalog-grid' }
]

const detailOptions = [
  { label: 'Document', value: 'document' },
  { label: 'Article', value: 'article' },
  { label: 'Catalog', value: 'catalog' }
]

const structuredDataOptions = [
  { label: 'Web page', value: 'WebPage' },
  { label: 'Article', value: 'Article' },
  { label: 'Blog post', value: 'BlogPosting' },
  { label: 'News article', value: 'NewsArticle' },
  { label: 'Product', value: 'Product' }
]


function options(kinds: string[]) {
  return props.fields
    .filter(field => !field.system && kinds.includes(field.kind))
    .map(field => ({
      label: field.title || field.key,
      value: field.id,
      description: `${field.key} · ${field.kind}`
    }))
}

const slotOptions = computed(() => ({
  title: options(['string', 'text']),
  description: options(['string', 'text', 'richtext']),
  image: options(['asset', 'asset_list']),
  body: options(['text', 'richtext']),
  gallery: options(['asset_list', 'asset']),
  price: options(['number', 'integer', 'string'])
}))

const slugOptions = computed(() => options(['string', 'text']))

const layoutId = computed<string | null>({
  get: () => props.modelValue.layoutId ?? null,
  set: (value) => {
    const next = { ...props.modelValue }
    if (value) next.layoutId = value
    else delete next.layoutId
    emit('update:modelValue', next)
  }
})

const layoutDescription = computed(() => layoutId.value !== (props.publishedPresentation?.layoutId ?? null)
  ? 'Layout changes apply on publish.'
  : undefined)

const collectionRoute = computed(() => `/${props.schemaKey}`)
const detailRoute = computed(() => `/${props.schemaKey}/:slug`)

function update(patch: Partial<SchemaPresentation>) {
  emit('update:modelValue', { ...props.modelValue, ...patch })
}

function updateSlot(slot: keyof SchemaPresentation['slots'], fieldId: unknown) {
  const slots = { ...props.modelValue.slots }
  if (typeof fieldId === 'string' && fieldId) slots[slot] = fieldId
  else delete slots[slot]
  update({ slots })
}

async function applyPreset(value: unknown) {
  if (value !== 'generic' && value !== 'article' && value !== 'catalog') return
  if (value === props.modelValue.preset) return
  const replacements = schemaPresentationPresetReplacements(props.modelValue, props.fields)
  if (replacements.length) {
    const accepted = await confirm({
      title: `Apply the ${value} starting presentation?`,
      body: `This replaces ${replacements.join(', ')}. Layout, slug source, and structured-data type stay unchanged.`,
      confirmLabel: 'Apply preset',
      confirmColor: 'warning'
    })
    if (!accepted) return
  }
  emit('update:modelValue', buildSchemaPresentationPreset(value, props.fields, props.modelValue))
}
</script>

<template>
  <section class="min-w-0 space-y-6" aria-labelledby="schema-public-presentation-heading">
    <div class="flex items-center justify-between gap-3">
      <h2 id="schema-public-presentation-heading" class="text-sm font-semibold text-highlighted">Public presentation</h2>
      <UBadge :label="draftDiffersFromPublished ? 'Unpublished changes' : publishedVersion ? `Published v${publishedVersion}` : 'Draft'" :color="draftDiffersFromPublished ? 'warning' : 'neutral'" variant="subtle" />
    </div>

    <UFormField label="Style">
      <URadioGroup :model-value="modelValue.preset" :items="presetOptions" value-key="value" orientation="horizontal" aria-label="Presentation style" @update:model-value="applyPreset" />
    </UFormField>

    <div class="grid gap-4 md:grid-cols-2">
      <UFormField label="Collection" :hint="collectionRoute">
        <USelect :model-value="modelValue.collectionTemplate" :items="collectionOptions" class="w-full" aria-label="Collection template" @update:model-value="update({ collectionTemplate: $event as SchemaPresentation['collectionTemplate'] })" />
      </UFormField>
      <UFormField label="Detail" :hint="detailRoute">
        <USelect :model-value="modelValue.detailTemplate" :items="detailOptions" class="w-full" aria-label="Detail template" @update:model-value="update({ detailTemplate: $event as SchemaPresentation['detailTemplate'] })" />
      </UFormField>
    </div>

    <fieldset class="min-w-0 space-y-4 border-t border-default pt-4">
      <legend class="text-sm font-medium text-highlighted">Fields</legend>
      <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <UFormField v-for="slot in (['title', 'description', 'image', 'body', 'gallery', 'price'] as const)" :key="slot" :label="`${slot[0]?.toUpperCase()}${slot.slice(1)}`">
          <USelectMenu :model-value="modelValue.slots[slot]" :items="slotOptions[slot]" value-key="value" label-key="label" clear :placeholder="`Auto-select ${slot}`" :aria-label="`${slot} presentation field`" class="w-full" @update:model-value="updateSlot(slot, $event)" />
        </UFormField>
      </div>
    </fieldset>

    <LayoutAssignmentSelect v-model="layoutId" label="Layout" :description="layoutDescription" placeholder="Inherit Site layout" />

    <details class="border-t border-default pt-4">
      <summary class="cursor-pointer text-sm font-medium text-muted">URLs & search metadata</summary>
      <div class="mt-4 grid gap-4 md:grid-cols-2">
        <UFormField label="Slug source">
          <USelectMenu :model-value="modelValue.slugFieldId" :items="slugOptions" value-key="value" label-key="label" clear placeholder="Use the title" aria-label="Slug source" class="w-full" @update:model-value="update({ slugFieldId: typeof $event === 'string' ? $event : undefined })" />
        </UFormField>
        <UFormField label="Structured data type">
          <USelect :model-value="modelValue.structuredDataType || 'WebPage'" :items="structuredDataOptions" aria-label="Structured data type" class="w-full" @update:model-value="update({ structuredDataType: $event as SchemaPresentation['structuredDataType'] })" />
        </UFormField>
      </div>
    </details>
  </section>
</template>
