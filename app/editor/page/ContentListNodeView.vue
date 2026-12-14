<script setup lang="ts">
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/vue-3'
import { feedSchema } from '~~/shared/content-list'

const props = defineProps<NodeViewProps>()
const preview = computed(() => props.node.type.name === 'contentPreview')
const list = computed(() => feedSchema(props.node.type.name).parse(props.node.attrs))

function select() {
  const pos = props.getPos()
  if (!props.editor.isEditable || pos == null) return
  props.editor.chain().setNodeSelection(pos).setMeta('openBlockProperties', true).run()
  props.editor.view.focus()
}
</script>

<template>
  <NodeViewWrapper
    as="section" contenteditable="false" role="group" :aria-label="list.heading || (preview ? 'Content Preview' : 'Content List')"
    class="not-prose my-4 min-w-0 cursor-pointer border-y border-muted py-2"
    :class="{ 'ring-2 ring-primary ring-offset-2': selected }" @click="select"
  >
    <div class="flex items-center justify-between gap-2">
      <span class="truncate text-xs text-muted">{{ list.schemaKey }}</span>
      <UButton size="xs" color="neutral" variant="outline" icon="i-lucide-settings-2" :label="preview ? 'Edit preview' : 'Edit list'" />
    </div>
    <div inert class="pointer-events-none select-none">
      <ContentListPreview :list="list" />
    </div>
  </NodeViewWrapper>
</template>
