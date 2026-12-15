<script setup lang="ts">
import type { JSONContent } from '@tiptap/vue-3'
import { normalizePagePath, publicRoutePattern } from '~~/shared/public-routing'
import { bindPageDocument, pageVariables, variableText } from '~~/shared/page-variables'
import { embeddedPageSamples, pageVariableContext } from '~/editor/page/variables'
import PageVariablePicker from '~/components/page-editor/PageVariablePicker.vue'
import PagePropertiesInspector from '~/components/page-editor/PagePropertiesInspector.vue'
import { createPageProfile } from '~/editor/profiles'
import type { EditorProfileCustomization } from '~/editor/profiles'
import { interactiveExtensions } from '~/editor/interactive'
import { editorStarterKit } from '~/editor/composition'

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

const samples = reactive<Record<string, string>>(Object.create(null))
const search = ref('')
const pattern = computed(() => {
  if (!publicPath.value.trim()) return
  try {
    return publicRoutePattern(normalizePagePath(publicPath.value))
  } catch { return undefined }
})
const names = computed(() => pattern.value?.names ?? [])
const captures = computed(() => Object.fromEntries(names.value.map(name => [name, samples[name] || ''])))
const variables = computed(() => pageVariables(captures.value, new URLSearchParams(search.value)))
provide(embeddedPageSamples, computed(() => ({
  sample: new URLSearchParams(captures.value).toString(), search: search.value
})))
provide(pageVariableContext, { names, variables })
const previewDocument = computed(() => mode.value === 'preview' ? bindPageDocument(value.value, variables.value) : null)

const editorProfile = createPageProfile(props.profile)
const extensions = interactiveExtensions(editorProfile, props.editable)

const { blocksOpen, dock } = useEditorBlocks()
const toolbarHostRef = ref<HTMLElement | null>(null)
const mode = ref<'edit' | 'preview'>('edit')
const viewport = ref<'desktop' | 'tablet' | 'mobile'>('desktop')
const settingsOpen = ref(false)

const isEditMode = computed(() => mode.value === 'edit')
const isEditing = computed(() => props.editable && isEditMode.value)
const viewportItems = [
  { label: 'Desktop', value: 'desktop', icon: 'i-lucide-monitor' },
  { label: 'Tablet', value: 'tablet', icon: 'i-lucide-tablet' },
  { label: 'Mobile', value: 'mobile', icon: 'i-lucide-smartphone' }
] as const
const framed = computed(() => !isEditMode.value && viewport.value !== 'desktop')

defineShortcuts({
  meta_shift_p: () => { mode.value = mode.value === 'edit' ? 'preview' : 'edit' },
  meta_shift_b: () => { if (isEditing.value) blocksOpen.value = !blocksOpen.value },
  meta_shift_i: () => { if (isEditMode.value) settingsOpen.value = true }
})
</script>

<template>
  <div class="flex h-full min-h-0 flex-col bg-default" data-page-editor-workspace>
    <UDashboardToolbar :class="{ 'grid grid-cols-[1fr_auto_1fr]': !isEditMode }">
      <UButton
        class="justify-self-start"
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
        class="rounded-md ring ring-default"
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
          variant="ghost"
          active-variant="subtle"
          :active="viewport === item.value"
          :aria-pressed="viewport === item.value"
          :ui="{ label: 'hidden lg:inline' }"
          @click="viewport = item.value"
        />
      </UFieldGroup>
      <div v-if="isEditMode" class="flex items-center gap-1.5">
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
        <USlideover v-model:open="settingsOpen" title="Page settings" :ui="{ body: 'p-0 sm:p-0' }">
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
      </div>
      <UPopover v-if="!isEditMode">
        <UButton label="URL values" icon="i-lucide-braces" color="neutral" variant="ghost" size="sm" :ui="{ label: 'hidden sm:inline' }" aria-label="URL values" />
        <template #content>
          <div class="w-72 space-y-3 p-3">
            <UFormField v-for="name in names" :key="name" :label="name">
              <UInput v-model="samples[name]" class="w-full" :aria-label="'Path ' + name" :maxlength="512" />
            </UFormField>
            <UFormField label="Query">
              <UInput v-model="search" aria-label="Query string" class="w-full" placeholder="?category=sports" />
            </UFormField>
          </div>
        </template>
      </UPopover>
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
          :class="{ 'preview-gutter p-3 sm:p-5': framed }"
          aria-label="Page canvas"
          data-page-editor-canvas-shell
        >
          <div
            class="relative mx-auto w-full bg-default"
            :class="[
              isEditMode ? 'h-full' : 'min-h-full flow-root',
              framed && 'ring-1 ring-accented shadow-sm',
              framed && (viewport === 'tablet' ? 'max-w-3xl' : 'max-w-sm')
            ]"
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
                :ui="{ base: 'min-h-[55vh] px-6 py-4 sm:px-16' }"
              >
                <Teleport v-if="isEditing && toolbarHostRef" :to="toolbarHostRef">
                  <CmsEditorTools v-model:blocks-open="blocksOpen" :editor="editor" :profile="editorProfile" :sidebar="dock">
                    <PageVariablePicker label="Insert variable" @select="editor.chain().focus().insertContent({ type: 'text', text: '{{' + $event + '}}' }).run()" />
                  </CmsEditorTools>
                </Teleport>

                <UEditorSuggestionMenu v-if="isEditing" :editor="editor" :items="editorProfile.suggestionGroups" :plugin-key="editorProfile.pluginKeys.suggestion" />
                <CmsEditorBlockHandle v-if="isEditing" :editor="editor" :profile="editorProfile" />
              </UEditor>
            </div>
            <h1 v-show="mode === 'preview'" class="mx-auto max-w-4xl break-words px-6 pt-7 text-3xl font-semibold sm:px-8">{{ variableText(pageTitle, variables) || 'Untitled page' }}</h1>
            <PageDocumentRenderer
              v-show="mode === 'preview'"
              :show-live-lists="mode === 'preview'"
              :document="previewDocument"
              class="mx-auto max-w-4xl content-start bg-default px-6 py-4 sm:px-8"
              data-page-editor-preview-surface
            />
          </div>
        </div>
      </main>
      <div ref="sidebar" class="min-h-0 shrink-0" />
    </div>
  </div>
</template>

<style scoped>
.preview-gutter {
  background-color: var(--ui-bg-muted);
  background-image: repeating-linear-gradient(135deg, transparent 0 6px, color-mix(in srgb, var(--ui-text-muted) 18%, transparent) 6px 7px);
}
</style>
