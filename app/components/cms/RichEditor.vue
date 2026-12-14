<script setup lang="ts">
import type { EditorToolbarItem } from '@nuxt/ui'
import type { Editor } from '@tiptap/vue-3'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import { markRaw } from 'vue'

import ImageUpload from '~/editor/RichEditorImageUpload'
import RichEditorImageUploadNode from '~/editor/RichEditorImageUploadNode.vue'
import { createRichTextProfile } from '~/editor/profiles'
import type { EditorProfileCustomization } from '~/editor/profiles'
import RichEditorLinkPopover from './RichEditorLinkPopover.vue'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<{
  modelValue: any
  placeholder?: string
  editable?: boolean
  profile?: EditorProfileCustomization
}>(), {
  placeholder: 'Write…',
  editable: true,
  profile: () => ({})
})

const emit = defineEmits<{
  'update:modelValue': [value: any]
}>()

const value = computed({
  get: () => props.modelValue,
  set: nextValue => emit('update:modelValue', nextValue)
})

const ImageUploadEditor = ImageUpload.extend({
  addNodeView() {
    return VueNodeViewRenderer(RichEditorImageUploadNode)
  }
})
const editorProfile = createRichTextProfile(props.profile, {
  editable: props.editable,
  imageUploadFactory: () => ImageUploadEditor.configure({})
})
const extensions = markRaw(editorProfile.extensions.map(extension => markRaw(extension)))
const getImageToolbarItems = (editor: Editor): EditorToolbarItem[][] => {
  const node = editor.state.doc.nodeAt(editor.state.selection.from)

  return [[{
    icon: 'i-lucide-download',
    to: node?.attrs?.src,
    download: true,
    tooltip: { text: 'Download' }
  }, {
    icon: 'i-lucide-refresh-cw',
    tooltip: { text: 'Replace' },
    onClick: () => {
      const { selection } = editor.state
      const pos = selection.from
      const current = editor.state.doc.nodeAt(pos)
      if (!current || current.type.name !== 'image') return
      editor.chain().focus().deleteRange({ from: pos, to: pos + current.nodeSize }).insertContentAt(pos, { type: 'imageUpload' }).run()
    }
  }], [{
    icon: 'i-lucide-trash',
    tooltip: { text: 'Delete' },
    onClick: () => {
      const pos = editor.state.selection.from
      const current = editor.state.doc.nodeAt(pos)
      if (current?.type.name === 'image') {
        editor.chain().focus().deleteRange({ from: pos, to: pos + current.nodeSize }).run()
      }
    }
  }]]
}
</script>

<template>
  <ClientOnly>
    <UEditor
      v-slot="{ editor }"
      v-model="value"
      content-type="json"
      :extensions="extensions"
      :handlers="editorProfile.handlers"
      :editable="editable"
      :placeholder="placeholder"
      class="hp-editor w-full min-h-48 rounded-md border border-default bg-default focus-within:border-primary"
      :ui="{ base: 'min-h-40 px-4 py-3' }"
      v-bind="$attrs"
    >
      <UEditorToolbar
        v-if="editable"
        :editor="editor"
        :items="editorProfile.toolbarGroups"
        class="flex-wrap border-b border-muted px-2 py-1"
      >
        <template #table>
          <CmsEditorTableMenu :editor="editor" />
        </template>
        <template #link>
          <RichEditorLinkPopover :editor="editor" auto-open />
        </template>
      </UEditorToolbar>

      <UEditorToolbar
        v-if="editable"
        :editor="editor"
        :items="getImageToolbarItems(editor)"
        layout="bubble"
        :plugin-key="editorProfile.pluginKeys.imageBubble"
        :should-show="({ editor: currentEditor, view }: any) => currentEditor.isActive('image') && view.hasFocus()"
      />

    </UEditor>
    <template #fallback>
      <USkeleton class="h-48 w-full" />
    </template>
  </ClientOnly>
</template>
