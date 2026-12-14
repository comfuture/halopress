<script setup lang="ts">
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/vue-3'
import { contentListSchema, type ContentList, type ContentPlacement } from '~~/shared/content-list'

const props = defineProps<NodeViewProps>()
const saved = computed(() => contentListSchema.parse(props.node.attrs))
const draft = ref<ContentList>(contentListSchema.parse(saved.value))
const open = ref(false)
const { data, pending, error, refresh } = useSiteMenuSourceOptions()
const schemas = computed(() => data.value?.schemas.map(schema => ({ label: schema.label, value: schema.schemaKey })) ?? [])
const pages = computed(() => data.value?.pages.map(page => ({ label: page.title, value: page.id })) ?? [])
const fields = computed(() => data.value?.schemas.find(schema => schema.schemaKey === draft.value.schemaKey)?.fields
  .filter(field => field.kind === 'enum' && field.filterable && field.enumValues.length) ?? [])
const remaining = computed(() => fields.value.filter(field => !draft.value.filters.some(filter => filter.fieldId === field.fieldId)))
const displays = [{ label: 'List', value: 'list' }, { label: 'Blog', value: 'blog' }, { label: 'Cards', value: 'cards' }]
const navigation = [{ label: 'More link', value: 'more' }, { label: 'Pagination', value: 'pages' }, { label: 'None', value: 'none' }]
const moreTarget = computed({
  get: () => draft.value.morePageId || ':collection',
  set: (value: string) => {
    draft.value.morePageId = value === ':collection' ? '' : value
  }
})
const scopes = [{ label: 'First page only', value: 'first' }, { label: 'Every page', value: 'each' }]
const kinds: { label: string, value: ContentPlacement['kind'] }[] = [{ label: 'Inline text', value: 'text' }, { label: 'Custom Page', value: 'page' }, { label: 'Banner', value: 'banner' }]
const validation = computed(() => contentListSchema.safeParse(draft.value))

function edit() {
  draft.value = contentListSchema.parse(saved.value)
  open.value = true
}

function commit() {
  if (!validation.value.success) return
  props.updateAttributes(validation.value.data)
  open.value = false
}

function addFilter(id: string) {
  const field = fields.value.find(item => item.fieldId === id)
  if (field) draft.value.filters.push({ fieldId: id, values: [field.enumValues[0]!.value] })
}

function field(id: string) {
  return fields.value.find(item => item.fieldId === id)
}

function insert(after: number) {
  if (draft.value.placements.length >= 8) return
  draft.value.placements.push({ id: crypto.randomUUID(), after, scope: 'first', kind: 'text', text: '' })
  nextTick(() => document.getElementById('slot-' + draft.value.placements.at(-1)?.id)?.scrollIntoView({ block: 'nearest' }))
}

function changeKind(index: number, kind: ContentPlacement['kind']) {
  const { id, after, scope } = draft.value.placements[index]!
  const common = { id, after, scope }
  draft.value.placements[index] = kind === 'text'
    ? { ...common, kind, text: '' }
    : kind === 'banner'
      ? { ...common, kind, assetId: '', alt: '', href: '', sponsored: true }
      : { ...common, kind, pageId: '' }
}

function move(index: number, delta: number) {
  const slots = draft.value.placements
  const slot = slots.splice(index, 1)[0]!
  slots.splice(index + delta, 0, slot)
}
</script>

<template>
  <NodeViewWrapper as="section" contenteditable="false" class="not-prose my-4 min-w-0 border-y border-muted py-2">
    <div class="flex items-center justify-between gap-2">
      <span class="truncate text-xs text-muted">{{ saved.schemaKey }}</span>
      <UButton size="xs" color="neutral" variant="outline" icon="i-lucide-settings-2" label="Edit list" @click="edit" />
    </div>
    <ContentListPreview :list="saved" />

    <USlideover v-model:open="open" title="Content List" :ui="{ content: 'max-w-3xl' }">
      <template #body>
        <p v-if="pending" role="status">Loading sources…</p>
        <UButton v-else-if="error" label="Retry loading sources" @click="refresh()" />
        <div v-else class="grid items-start gap-6 md:grid-cols-2">
          <div class="min-w-0 space-y-4">
            <UFormField label="Collection">
              <USelectMenu
                v-model="draft.schemaKey" :items="schemas" value-key="value" class="w-full"
                @update:model-value="draft.filters = []"
              />
            </UFormField>
            <UFormField label="Heading">
              <UInput v-model="draft.heading" class="w-full" placeholder="Optional" :maxlength="120" />
            </UFormField>
            <div v-for="(filter, index) in draft.filters" :key="filter.fieldId" class="flex items-end gap-1">
              <UFormField :label="field(filter.fieldId)?.label || 'Unavailable field'" class="min-w-0 grow">
                <USelectMenu
                  v-if="field(filter.fieldId)?.searchMode === 'exact_set'"
                  v-model="filter.values" multiple :items="field(filter.fieldId)?.enumValues" value-key="value" class="w-full"
                />
                <USelectMenu
                  v-else v-model="filter.values[0]" :items="field(filter.fieldId)?.enumValues"
                  value-key="value" class="w-full"
                />
              </UFormField>
              <UButton color="neutral" variant="ghost" icon="i-lucide-x" aria-label="Remove filter" @click="draft.filters.splice(index, 1)" />
            </div>
            <USelectMenu
              v-if="remaining.length && draft.filters.length < 4" :model-value="undefined"
              placeholder="Add filter" aria-label="Add filter" :items="remaining" value-key="fieldId" class="w-full"
              @update:model-value="addFilter"
            />
            <div class="grid grid-cols-2 gap-3">
              <UFormField label="Display"><USelect v-model="draft.display" :items="displays" class="w-full" /></UFormField>
              <UFormField label="Order"><USelect v-model="draft.order" :items="[{label: 'Newest', value: 'desc'}, {label: 'Oldest', value: 'asc'}]" class="w-full" /></UFormField>
              <UFormField label="Stories"><UInput v-model.number="draft.limit" type="number" :min="1" :max="24" /></UFormField>
              <UFormField v-if="draft.navigation !== 'pages'" label="Skip first"><UInput v-model.number="draft.skip" type="number" :min="0" :max="24" /></UFormField>
            </div>
            <UFormField label="Navigation">
              <USelect v-model="draft.navigation" :items="navigation" class="w-full" @update:model-value="draft.skip = 0; draft.morePageId = ''" />
            </UFormField>
            <UFormField v-if="draft.navigation === 'more'" label="More destination">
              <USelectMenu v-model="moreTarget" :items="[{ label: 'Matching collection', value: ':collection' }, ...pages]" value-key="value" class="w-full" />
            </UFormField>
            <section v-for="(slot, i) in draft.placements" :id="'slot-' + slot.id" :key="slot.id" class="space-y-2 border-t border-muted pt-3">
              <div class="flex gap-1">
                <USelect :model-value="slot.kind" :items="kinds" class="grow" aria-label="Insert type" @update:model-value="changeKind(i, $event)" />
                <UButton color="neutral" variant="ghost" icon="i-lucide-arrow-up" aria-label="Move insert up" :disabled="!i" @click="move(i, -1)" />
                <UButton color="neutral" variant="ghost" icon="i-lucide-arrow-down" aria-label="Move insert down" :disabled="i === draft.placements.length - 1" @click="move(i, 1)" />
                <UButton color="neutral" variant="ghost" icon="i-lucide-trash" aria-label="Remove insert" @click="draft.placements.splice(i, 1)" />
              </div>
              <div class="flex items-center gap-2">
                <span class="text-sm">After</span>
                <UInput v-model.number="slot.after" type="number" aria-label="After story" class="w-20" :min="1" :max="draft.limit" />
                <USelect v-model="slot.scope" :items="scopes" aria-label="Repeat" class="grow" />
              </div>
              <UTextarea v-if="slot.kind === 'text'" v-model="slot.text" placeholder="Add text" aria-label="Inline text" class="w-full" />
              <USelectMenu v-else-if="slot.kind === 'page'" v-model="slot.pageId" placeholder="Select published Page" aria-label="Published Page" :items="pages" value-key="value" class="w-full" />
              <template v-else>
                <CmsAssetPicker label="Banner image" image-only :model-value="slot.assetId || null" @update:model-value="slot.assetId = $event || ''" />
                <UInput v-model="slot.alt" aria-label="Alternative text" placeholder="Alternative text" class="w-full" />
                <UInput v-model="slot.href" aria-label="Banner link" placeholder="Optional link" class="w-full" />
                <UCheckbox v-model="slot.sponsored" label="Sponsored" />
              </template>
            </section>
            <UButton color="neutral" variant="outline" icon="i-lucide-plus" label="Add placement" :disabled="draft.placements.length >= 8" @click="insert(1)" />
          </div>
          <div class="min-w-0">
            <ContentListPreview v-if="validation.success" :list="validation.data" :insert="draft.placements.length < 8" @insert="insert" />
            <p v-else role="alert" class="text-sm text-warning">Complete each field and check the story positions.</p>
          </div>
        </div>
      </template>
      <template #footer>
        <UButton label="Apply" :disabled="!validation.success || pending" @click="commit" />
        <UButton color="neutral" variant="ghost" label="Cancel" @click="open = false" />
      </template>
    </USlideover>
  </NodeViewWrapper>
</template>
