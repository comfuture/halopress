<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { mapEditorItems } from '@nuxt/ui/utils/editor'
import type { Editor } from '@tiptap/vue-3'
import type { Node } from '@tiptap/pm/model'
import { insertItems } from '~/editor/composition'
import type { EditorProfile } from '~/editor/profiles'

const props = defineProps<{ editor: Editor, profile: EditorProfile }>()
const position = ref<number>()
// Keep the same target while crossing its left padding to reach the grip.
// Column slots, FAQ titles and action rows belong to their container.
const nested = {
  edgeDetection: 'none' as const,
  rules: [{
    id: 'movableBlocks',
    evaluate: ({ node, parent }: { node: Node, parent: Node | null }) =>
      node.type.isInGroup('block') && !['tableCell', 'listItem', 'taskItem'].includes(parent?.type.name ?? '') ? 0 : 1000
  }]
}

const items = computed(() => {
  const { editor, profile } = props
  const pos = position.value
  if (pos == null || pos >= editor.state.doc.content.size) return []
  const node = editor.state.doc.nodeAt(pos)
  if (!node?.isBlock) return []
  const context = { editor, node: node.toJSON(), pos }
  const groups = profile.quickMenuGroups.flatMap(create => create(context))
  const menu = mapEditorItems(editor, groups, profile.handlers) as DropdownMenuItem[][]
  const $pos = editor.state.doc.resolve(pos)
  for (let depth = $pos.depth; depth > 0; depth--) {
    const parent = insertItems.find(item => item.kind === $pos.node(depth).type.name)
    if (!parent) continue
    menu.unshift([{
      label: `Select ${parent.label}`, icon: parent.icon,
      onSelect: () => editor.chain().focus().setNodeSelection($pos.before(depth)).run()
    }])
    break
  }
  return menu
})

function setOpen(open: boolean) {
  const chain = props.editor.chain().setMeta('lockDragHandle', open)
  if (open && position.value != null) chain.setNodeSelection(position.value)
  chain.run()
}
</script>

<template>
  <UEditorDragHandle
    v-slot="{ ui }" :editor="editor" :plugin-key="profile.pluginKeys.dragHandle"
    :nested="nested" :options="{ offset: 3 }" @hover="position = $event.pos"
  >
    <UDropdownMenu
      v-slot="{ open }" :modal="false" :items="items" :content="{ side: 'left' }"
      :ui="{ content: 'w-48', label: 'text-xs' }" @update:open="setOpen"
    >
      <UButton
        color="neutral" variant="ghost" active-variant="soft" size="sm"
        icon="i-lucide-grip-vertical" :active="open" :class="ui.handle()"
        aria-label="Block actions"
      />
    </UDropdownMenu>
  </UEditorDragHandle>
</template>
