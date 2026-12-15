<script setup lang="ts">
import type { Editor, EditorEvents } from '@tiptap/vue-3'
import type { EditorProfile } from '~/editor/profiles'
import { bindPaletteDrop } from '~/editor/paletteDrop'

const props = defineProps<{
  editor: Editor
  profile: EditorProfile
  sidebar?: HTMLElement | null
}>()
const host = useTemplateRef('host')
const compact = ref(false)
const expanded = ref(false)
const blocksOpen = defineModel<boolean>('blocksOpen', { required: true })

onMounted(() => {
  // Switching tool groups changes the observed toolbar's height.
  let frame = 0
  const observer = new ResizeObserver(([entry]) => {
    if (!entry) return
    const narrow = entry.contentRect.width < 620
    cancelAnimationFrame(frame)
    if (compact.value !== narrow) {
      frame = requestAnimationFrame(() => {
        compact.value = narrow
      })
    }
  })
  observer.observe(host.value!)
  const unbind = bindPaletteDrop(props.editor)
  function openProperties({ transaction }: EditorEvents['transaction']) {
    if (transaction.getMeta('openBlockProperties')) blocksOpen.value = true
  }
  props.editor.on('transaction', openProperties)
  onBeforeUnmount(() => {
    props.editor.off('transaction', openProperties)
    unbind()
    cancelAnimationFrame(frame)
    observer.disconnect()
  })
})

function groups(primary: boolean) {
  return props.profile.toolbarGroups.map(group => group.filter((item) => {
    const common = ('kind' in item && (item.kind === 'undo' || item.kind === 'redo'))
      || ('mark' in item && (item.mark === 'bold' || item.mark === 'italic'))
      || ('slot' in item && item.slot === 'link')
    return common === primary
  })).filter(group => group.length)
}
const visible = computed(() => compact.value ? groups(true) : props.profile.toolbarGroups)
const extra = computed(() => groups(false))

function returnFocus(event: Event) {
  event.preventDefault()
  if (!props.editor.isDestroyed) props.editor.view.focus()
}
</script>

<template>
  <div ref="host" class="w-full min-w-0 px-2 py-1">
    <div class="flex items-center gap-1">
      <UEditorToolbar :editor="editor" :items="visible" :size="compact ? 'md' : 'sm'" class="flex-wrap">
        <template #table><CmsEditorTableMenu :editor="editor" /></template>
        <template #link><CmsRichEditorLinkPopover :editor="editor" auto-open /></template>
      </UEditorToolbar>
      <slot />
      <UButton
        v-if="compact" icon="i-lucide-ellipsis" aria-label="More formatting" color="neutral"
        size="sm" variant="ghost" :aria-expanded="expanded" :active="expanded" @click="expanded = !expanded"
      />
    </div>
    <UEditorToolbar v-if="compact && expanded" :editor="editor" :items="extra" class="flex-wrap border-t border-muted pt-1 mt-1">
      <template #table><CmsEditorTableMenu :editor="editor" /></template>
    </UEditorToolbar>

    <Teleport v-if="sidebar && blocksOpen" :to="sidebar">
      <aside class="h-full w-68 overflow-y-auto border-l border-muted bg-default" aria-label="Blocks">
        <CmsEditorBlocks :editor="editor" />
      </aside>
    </Teleport>
    <USlideover
      v-if="!sidebar" v-model:open="blocksOpen" title="Blocks"
      :ui="{ body: 'p-0 sm:p-0', content: 'max-w-xs' }"
      :content="{ onCloseAutoFocus: returnFocus }"
    >
      <template #body>
        <CmsEditorBlocks :editor="editor" :draggable="false" @insert="blocksOpen = false" />
      </template>
    </USlideover>
  </div>
</template>
