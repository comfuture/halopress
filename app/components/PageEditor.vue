<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { mapEditorItems } from '@nuxt/ui/utils/editor'
import type { Editor, JSONContent } from '@tiptap/vue-3'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import { markRaw } from 'vue'
import PagePropertiesInspector from '~/components/page-editor/PagePropertiesInspector.vue'
import { createPageProfile } from '~/editor/profiles'
import type { EditorProfileCustomization } from '~/editor/profiles'
import { editorStarterKit } from '~/editor/composition'
import ImageUpload from '~/editor/RichEditorImageUpload'
import RichEditorImageUploadNode from '~/editor/RichEditorImageUploadNode.vue'

const props = withDefaults(defineProps<{
  editable?: boolean
  profile?: EditorProfileCustomization
  pageValidationMessage?: string
  publishedLayoutId?: string | null
  hasPublishedRevision?: boolean
}>(), {
  editable: true,
  profile: () => ({})
})

const value = defineModel<JSONContent | null>({ default: null })
const pageTitle = defineModel<string>('pageTitle', { default: '' })
const publicPath = defineModel<string>('publicPath', { default: '' })
const description = defineModel<string>('description', { default: '' })
const socialImageAssetId = defineModel<string>('socialImageAssetId', { default: '' })
const layoutId = defineModel<string | null>('layoutId', { default: null })

const ImageUploadEditor = ImageUpload.extend({
  addNodeView() {
    return VueNodeViewRenderer(RichEditorImageUploadNode)
  }
})
const editorProfile = createPageProfile(props.profile, {
  imageUploadFactory: () => ImageUploadEditor.configure({})
})
const extensions = markRaw(editorProfile.extensions.map(extension => markRaw(extension)))

const sidebar = useTemplateRef('sidebar')
const toolbarHostRef = ref<HTMLElement | null>(null)
const selectedDragNode = ref<{ node: JSONContent | null, pos: number } | null>(null)
const mode = ref<'edit' | 'preview'>('edit')
const viewport = ref<'desktop' | 'tablet' | 'mobile'>('desktop')
const settingsOpen = ref(false)
const blocksOpen = ref<boolean>()

const isEditMode = computed(() => mode.value === 'edit')
const isEditing = computed(() => props.editable && isEditMode.value)
const viewportItems = [
  { label: 'Desktop', value: 'desktop', icon: 'i-lucide-monitor' },
  { label: 'Tablet', value: 'tablet', icon: 'i-lucide-tablet' },
  { label: 'Mobile', value: 'mobile', icon: 'i-lucide-smartphone' }
]
const isFullWidthCanvas = computed(() => isEditMode.value || viewport.value === 'desktop')
const canvasStyle = computed(() => ({
  width: '100%',
  maxWidth: isFullWidthCanvas.value ? 'none' : viewport.value === 'tablet' ? '48rem' : '24rem'
}))
const canvasShellClass = computed(() => isFullWidthCanvas.value ? 'p-0' : 'p-3 sm:p-5')
const canvasSurfaceClass = computed(() => isFullWidthCanvas.value
  ? 'rounded-none border-0 shadow-none'
  : 'rounded-md border border-muted shadow-sm')

const getDragHandleItems = (editor: Editor): DropdownMenuItem[][] => {
  const selected = selectedDragNode.value
  if (!selected?.node?.type) return []
  const groups = editorProfile.quickMenuGroups.flatMap(create => create({
    editor,
    node: selected.node!,
    pos: selected.pos
  }))
  return mapEditorItems(editor, groups as any, editorProfile.handlers) as DropdownMenuItem[][]
}

function onDragNodeChange(event: { node: JSONContent | null, pos: number }) {
  selectedDragNode.value = event
}

function selectDragNode(editor: Editor) {
  const selected = selectedDragNode.value
  if (selected?.node && Number.isInteger(selected.pos)) editor.commands.setNodeSelection(selected.pos)
}

function setDragMenuOpen(editor: Editor, open: boolean) {
  if (open) selectDragNode(editor)
  editor.chain().setMeta('lockDragHandle', open).run()
}

defineShortcuts({
  meta_shift_p: () => { mode.value = mode.value === 'edit' ? 'preview' : 'edit' },
  meta_shift_b: () => { if (isEditing.value) blocksOpen.value = !blocksOpen.value },
  meta_shift_i: () => { if (isEditMode.value) settingsOpen.value = true }
})
</script>

<template>
  <div class="flex h-full min-h-0 flex-col bg-default" data-page-editor-workspace>
    <UDashboardToolbar>
      <template #left>
        <UButton
          :label="mode === 'edit' ? 'Preview' : 'Edit'"
          :icon="mode === 'edit' ? 'i-lucide-eye' : 'i-lucide-pencil'"
          color="neutral"
          variant="ghost"
          size="sm"
          :disabled="!editable"
          @click="mode = mode === 'edit' ? 'preview' : 'edit';"
        />
        <UFieldGroup
          v-if="!isEditMode"
          size="sm"
          role="group"
          aria-label="Canvas viewport"
          data-page-editor-viewport-group
        >
          <UButton
            v-for="item in viewportItems"
            :key="item.value"
            :label="item.label"
            :icon="item.icon"
            :aria-label="item.label"
            color="neutral"
            :variant="viewport === item.value ? 'soft' : 'ghost'"
            :ui="{ label: 'hidden lg:inline' }"
            @click="viewport = item.value as typeof viewport;"
          />
        </UFieldGroup>
      </template>

      <template #right>
        <UButton
          v-if="isEditing"
          icon="i-lucide-blocks"
          label="Blocks"
          color="neutral"
          variant="ghost"
          active-variant="soft"
          size="sm"
          :active="blocksOpen"
          :aria-expanded="blocksOpen"
          @click="blocksOpen = !blocksOpen"
        />
        <USlideover v-if="isEditMode" v-model:open="settingsOpen" title="Page settings" :ui="{ body: 'p-0 sm:p-0' }">
          <UButton icon="i-lucide-settings-2" label="Page settings" aria-label="Page settings" :ui="{ label: 'max-[360px]:hidden' }" color="neutral" variant="ghost" size="sm" />
          <template #body>
            <PagePropertiesInspector
              v-model:public-path="publicPath"
              v-model:description="description"
              v-model:social-image-asset-id="socialImageAssetId"
              v-model:layout-id="layoutId"
              :disabled="!isEditing"
              :published-layout-id="publishedLayoutId"
              :has-published-revision="hasPublishedRevision"
            />
          </template>
        </USlideover>
      </template>
    </UDashboardToolbar>

    <p v-if="pageValidationMessage" role="status" class="px-4 py-1 text-sm text-warning">{{ pageValidationMessage }}</p>
    <div class="flex min-h-0 flex-1">
      <main class="flex min-h-0 min-w-0 flex-1 flex-col">
        <div
          v-show="isEditing"
          ref="toolbarHostRef"
          class="sticky top-0 z-20 flex min-h-11 items-center shrink-0 border-b border-muted bg-default/95 backdrop-blur"
          data-page-editor-toolbar-host
        />
        <div
          class="min-h-0 flex-1 overflow-auto"
          :class="canvasShellClass"
          aria-label="Page canvas"
          data-page-editor-canvas-shell
        >
          <div
            class="relative mx-auto h-full min-h-0 transition-[max-width] duration-100"
            :style="canvasStyle"
            data-page-editor-canvas
          >
            <div
              v-show="mode === 'edit'"
              class="h-full min-h-0"
              :aria-hidden="mode === 'preview'"
              data-page-editor-edit-surface
            >
              <div class="mx-auto max-w-4xl px-6 pt-7 sm:px-16">
                <input v-model="pageTitle" aria-label="Page title" placeholder="Untitled page" :disabled="!editable" class="w-full bg-transparent text-3xl font-semibold tracking-tight text-highlighted outline-none placeholder:text-dimmed focus-visible:underline decoration-primary/40 underline-offset-8">
              </div>
              <UEditor
                placeholder="Write or type / for commands"
                :editor-props="{ attributes: { 'aria-label': 'Page body' } }"
                v-slot="{ editor }"
                v-model="value"
                content-type="json"
                :starter-kit="editorStarterKit"
                :extensions="extensions"
                :handlers="editorProfile.handlers"
                :editable="isEditing"
                class="hp-editor mx-auto flex min-h-full w-full max-w-4xl flex-col bg-default"
                :class="canvasSurfaceClass"
                :ui="{ base: 'min-h-[55vh] px-6 py-4 sm:px-16' }"
              >
                <Teleport v-if="isEditing && toolbarHostRef" :to="toolbarHostRef">
                  <CmsEditorTools v-model:blocks-open="blocksOpen" :editor="editor" :profile="editorProfile" :sidebar="sidebar" />
                </Teleport>

                <UEditorSuggestionMenu v-if="isEditing" :editor="editor" :items="editorProfile.suggestionGroups" :plugin-key="editorProfile.pluginKeys.suggestion" />
                <UEditorDragHandle
                  v-if="isEditing"
                  v-slot="{ ui }"
                  :editor="editor"
                  :plugin-key="editorProfile.pluginKeys.dragHandle"
                  class="inline-flex"
                  @node-change="onDragNodeChange"
                >
                  <UDropdownMenu
                    v-slot="{ open }"
                    :modal="false"
                    :items="getDragHandleItems(editor)"
                    :content="{ side: 'left' }"
                    :ui="{ content: 'w-48', label: 'text-xs' }"
                    @update:open="setDragMenuOpen(editor, $event)"
                  >
                    <UButton
                      color="neutral"
                      variant="ghost"
                      active-variant="soft"
                      size="sm"
                      icon="i-lucide-grip-vertical"
                      :active="open"
                      :class="ui.handle()"
                      aria-label="Block actions"
                    />
                  </UDropdownMenu>
                </UEditorDragHandle>
              </UEditor>
            </div>
            <h1 v-show="mode === 'preview'" class="mx-auto max-w-4xl px-6 pt-7 text-3xl font-semibold sm:px-8">{{ pageTitle || 'Untitled page' }}</h1>
            <PageDocumentRenderer
              v-show="mode === 'preview'"
              :document="value"
              class="mx-auto max-w-4xl content-start bg-default px-6 py-4 sm:px-8"
              :class="canvasSurfaceClass"
              data-page-editor-preview-surface
            />
          </div>
        </div>
      </main>
      <div ref="sidebar" class="min-h-0 shrink-0" />
    </div>
  </div>
</template>
