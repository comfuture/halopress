<script setup lang="ts">
import type { Editor } from '@tiptap/vue-3'
import type { DropdownMenuItem } from '@nuxt/ui'

const props = defineProps<{ editor: Editor, disabled?: boolean }>()
const items = computed<DropdownMenuItem[][]>(() => {
  const editor = props.editor
  const chain = () => {
    editor.view.focus()
    return editor.chain()
  }
  if (!editor.isActive('table')) return [[{
    label: 'Insert table (3 × 3)',
    icon: 'i-lucide-table',
    onSelect: () => { chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() }
  }]]
  return [[
    { label: 'Add row above', onSelect: () => { chain().addRowBefore().run() } },
    { label: 'Add row below', onSelect: () => { chain().addRowAfter().run() } },
    { label: 'Add column left', onSelect: () => { chain().addColumnBefore().run() } },
    { label: 'Add column right', onSelect: () => { chain().addColumnAfter().run() } },
    { label: 'Toggle header row', onSelect: () => { chain().toggleHeaderRow().run() } },
    { label: 'Merge or split cells', disabled: !editor.can().mergeOrSplit(), onSelect: () => { chain().mergeOrSplit().run() } }
  ], [
    { label: 'Delete row', onSelect: () => { chain().deleteRow().run() } },
    { label: 'Delete column', onSelect: () => { chain().deleteColumn().run() } },
    { label: 'Delete table', color: 'error', onSelect: () => { chain().deleteTable().run() } }
  ]]
})
</script>

<template>
  <UDropdownMenu :items="items" :modal="false" :content="{ onCloseAutoFocus: (event: Event) => event.preventDefault() }">
    <UButton icon="i-lucide-table" color="neutral" variant="ghost" size="sm" aria-label="Table" :disabled="disabled" :active="editor.isActive('table')" />
  </UDropdownMenu>
</template>
