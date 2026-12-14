<script setup lang="ts">
import type { Editor } from '@tiptap/vue-3'
import { activeComposition, changeComposition, insertComposition, palette, resizeColumns, type PaletteKind } from '~/editor/composition'
import { calloutTones, columnCounts, columnRatios, narrowColumns } from '~~/shared/composition'
import { paletteType } from '~/editor/paletteDrop'

const props = withDefaults(defineProps<{ editor: Editor, draggable?: boolean }>(), { draggable: true })
const items = palette.filter(item => props.editor.schema.nodes[item.kind])
const current = computed(() => activeComposition(props.editor))
const columns = computed(() => activeComposition(props.editor, 'columns'))
const emit = defineEmits<{ insert: [] }>()

function startDrag(event: DragEvent, kind: PaletteKind) {
  if (!event.dataTransfer) return
  event.dataTransfer.effectAllowed = 'copy'
  event.dataTransfer.setData(paletteType, kind)
}

function insert(kind: PaletteKind) {
  insertComposition(props.editor, kind).run()
  props.editor.view.focus()
  emit('insert')
}

function finish(action: 'unwrap' | 'exit') {
  changeComposition(props.editor, action)
  emit('insert')
}

const count = computed(() => columns.value?.node.childCount ?? 2)
const narrow = computed(() => narrowColumns(columns.value?.node.attrs.narrow, count.value))
const widths = { even: '1 : 1', wideLeft: '2 : 1', wideRight: '1 : 2' }
</script>

<template>
  <section class="p-3" aria-label="Block palette">
    <UButton
      v-for="item in items" :key="item.kind"
      :draggable="draggable" class="w-full" :class="draggable ? 'cursor-grab active:cursor-grabbing' : 'py-3'" color="neutral" variant="ghost"
      :icon="item.icon" :label="item.label" :trailing-icon="draggable ? 'i-lucide-grip-vertical' : undefined"
      :ui="{ trailingIcon: 'ms-auto size-4 text-dimmed' }"
      @dragstart="startDrag($event, item.kind)" @click="insert(item.kind)"
    />
  </section>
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
          :active="columns.node.attrs.ratio === ratio" :label="widths[ratio]"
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
    <UButton class="w-full" icon="i-lucide-ungroup" :label="`Unwrap ${current.label.toLowerCase()}`" size="sm" color="neutral" variant="ghost" @click="finish('unwrap')" />
    <UButton class="w-full" icon="i-lucide-corner-down-left" label="Continue below" size="sm" color="neutral" variant="ghost" @click="finish('exit')" />
  </section>
</template>
