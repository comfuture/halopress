<script setup lang="ts">
import type { Editor } from '@tiptap/vue-3'
import { insertFollowingList, compositionPath, changeComposition, insertComposition, palette, resizeColumns, type PaletteKind } from '~/editor/composition'
import { calloutTones, columnCounts, columnRatios, narrowColumns } from '~~/shared/composition'
import { boxAppearance, isBox } from '~~/shared/box'
import { feedSchema, isFeedBlock, type ContentList } from '~~/shared/content-list'
import { paletteType } from '~/editor/paletteDrop'

const props = withDefaults(defineProps<{ editor: Editor, draggable?: boolean }>(), { draggable: true })
const items = palette.filter(item => props.editor.schema.nodes[item.kind])
const path = computed(() => compositionPath(props.editor))
const current = computed(() => path.value.at(-1))
const list = computed(() => current.value && isFeedBlock(current.value.kind) ? feedSchema(current.value.kind).parse(current.value.node.attrs) : null)
const columns = computed(() => current.value?.kind === 'columns' ? current.value.node : undefined)
const emit = defineEmits<{ insert: [] }>()

function startDrag(event: DragEvent, kind: PaletteKind) {
  if (!event.dataTransfer) return
  event.dataTransfer.effectAllowed = 'copy'
  event.dataTransfer.setData(paletteType, kind)
}

function insert(kind: PaletteKind) {
  insertComposition(props.editor, kind).run()
  props.editor.view.focus()
  if (!isFeedBlock(kind)) emit('insert')
}

function updateList(value: ContentList) {
  const editor = props.editor
  const kind = current.value?.kind
  if (editor.isEditable && isFeedBlock(kind) && editor.getAttributes(kind).id === value.id) {
    editor.commands.updateAttributes(kind, value)
  }
}

function finish(action: 'unwrap' | 'exit') {
  changeComposition(props.editor, action)
  emit('insert')
}

const count = computed(() => columns.value?.childCount ?? 2)
const narrow = computed(() => narrowColumns(columns.value?.attrs.narrow, count.value))
const widths = { even: '1 : 1', wideLeft: '2 : 1', wideRight: '1 : 2' }
</script>

<template>
  <section class="grid grid-cols-2 gap-0.5 p-2" aria-label="Block palette">
    <UButton
      v-for="item in items" :key="item.kind"
      :draggable="draggable" class="w-full" size="sm" :class="[draggable ? 'cursor-grab active:cursor-grabbing' : 'py-3', item.kind === 'contentPreview' && 'col-span-2']" color="neutral" variant="ghost"
      :icon="item.icon" :label="item.label"
      @dragstart="startDrag($event, item.kind)" @click="insert(item.kind)"
    />
  </section>
  <nav v-if="path.length > 1" aria-label="Parent blocks" class="flex flex-wrap gap-1 border-t border-muted px-3 py-1">
    <UButton
      v-for="parent in path.slice(0, -1)" :key="parent.pos"
      icon="i-lucide-corner-left-up" size="xs" color="neutral" variant="ghost"
      :label="parent.label" :aria-label="`Select ${parent.label}`" @click="editor.commands.setNodeSelection(parent.pos)"
    />
  </nav>
  <section v-if="columns" aria-label="Column settings" class="space-y-4 border-t border-muted p-4">
    <UFormField label="Columns per row">
      <UFieldGroup class="w-full">
        <UButton
          v-for="number in columnCounts" :key="number" class="flex-1 justify-center"
          color="neutral" variant="outline" active-variant="solid"
          :active="number === count" :aria-pressed="number === count" :label="String(number)"
          @click="resizeColumns(editor, number)"
        />
      </UFieldGroup>
    </UFormField>
    <UFormField v-if="count === 2" label="Widths">
      <UFieldGroup class="w-full">
        <UButton
          v-for="ratio in columnRatios" :key="ratio" class="flex-1 justify-center"
          color="neutral" variant="outline" active-variant="solid"
          :active="columns.attrs.ratio === ratio" :label="widths[ratio]"
          @click="changeComposition(editor, { ratio })"
        />
      </UFieldGroup>
    </UFormField>
    <USwitch label="Adapt to narrow screens" :model-value="narrow !== null" @update:model-value="changeComposition(editor, { narrow: $event ? 1 : null })" />
    <UFormField v-if="narrow !== null" label="Columns on narrow screens">
      <UInputNumber
        class="w-full" :model-value="narrow" :min="1" :max="count"
        @update:model-value="changeComposition(editor, { narrow: narrowColumns($event, count) })"
      />
    </UFormField>
    <UButton v-if="count === 2" icon="i-lucide-arrow-left-right" label="Swap columns" size="sm" color="neutral" variant="ghost" @click="changeComposition(editor, 'swap')" />
  </section>
  <section v-if="current" class="space-y-3 border-t border-muted p-4" aria-label="Block properties">
    <CmsContentListProperties v-if="list" :key="list.id" :list="list" @change="updateList" @follow="insertFollowingList(editor)" />
    <CmsBoxProperties
      v-if="isBox(current.kind)"
      :key="current.pos"
      :kind="current.kind"
      :href="current.node.attrs.href"
      @link="changeComposition(editor, { href: $event })"
      :has-image="current.node.firstChild?.type.name === 'image'"
      :appearance="boxAppearance(current.kind, current.node.attrs.appearance)"
      @change="changeComposition(editor, { appearance: $event })"
    />
    <UFormField v-if="current.kind === 'callout'" label="Callout">
      <UFieldGroup class="w-full">
        <UButton
          v-for="tone in calloutTones" :key="tone" class="flex-1 justify-center"
          color="neutral" variant="outline" active-variant="solid"
          :active="current.node.attrs.tone === tone" :label="tone[0]!.toUpperCase() + tone.slice(1)"
          @click="changeComposition(editor, { tone })"
        />
      </UFieldGroup>
    </UFormField>
    <UButton v-if="!list" class="w-full" icon="i-lucide-ungroup" :label="`Unwrap ${current.label.toLowerCase()}`" size="sm" color="neutral" variant="ghost" @click="finish('unwrap')" />
    <UButton class="w-full" icon="i-lucide-corner-down-left" label="Continue below" size="sm" color="neutral" variant="ghost" @click="finish('exit')" />
  </section>
</template>
