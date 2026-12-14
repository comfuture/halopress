<script setup lang="ts">
import type { JSONContent } from '@tiptap/vue-3'
import { derivePublicSeoTitle } from '~~/shared/public-seo'
import PageEditor from '~/components/PageEditor.vue'
import { pageValidationError } from '~/editor/page/validation'

definePageMeta({
  layout: 'desk'
})

const emptyDoc: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] }

const state = reactive({
  title: '',
  publicPath: '',
  description: '',
  socialImageAssetId: '',
  structuredDataType: '',
  layoutId: null as string | null,
  content: emptyDoc as JSONContent
})

function publicMetadataPayload() {
  return {
    publicPath: state.publicPath,
    seo: {
      title: derivePublicSeoTitle(state.title),
      description: state.description || undefined,
      imageAssetId: state.socialImageAssetId || undefined,
      structuredDataType: state.structuredDataType || undefined
    }
  }
}

function buildSnapshot() {
  return {
    title: state.title || '',
    layoutId: state.layoutId,
    ...publicMetadataPayload(),
    content: state.content
  }
}

const { action, isDirty, create } = useCreateDocument({
  endpoint: '/api/page',
  destination: '/_desk/pages',
  snapshot: buildSnapshot
})
const validationMessage = computed(() => pageValidationError(state.content, true))
const canSaveDraft = computed(() => !action.value && isDirty.value)
const canPublish = computed(() => !action.value && isDirty.value && !validationMessage.value)
</script>

<template>
  <UDashboardPanel
    id="desk-pages-new"
    :ui="{ root: 'min-h-0 overflow-hidden', body: 'min-h-0 overflow-hidden p-0 sm:p-0' }"
  >
    <template #header>
      <CmsEditorNavbar
        parent-label="Pages" parent-to="/_desk/pages"
        :title="state.title || 'New page'"
        :dirty="isDirty"
        :can-save-draft="canSaveDraft"
        :saving-draft="action === 'save'"
        :can-publish="canPublish"
        :publishing="action === 'publish'"
        @save-draft="canSaveDraft && create('save')"
        @publish="canPublish && create('publish')"
      />
    </template>

    <template #body>
      <div class="flex h-full min-h-0 flex-col" :inert="!!action">
        <PageEditor
          v-model="state.content"
          v-model:page-title="state.title"
          v-model:public-path="state.publicPath"
          v-model:description="state.description"
          v-model:social-image-asset-id="state.socialImageAssetId"
          v-model:layout-id="state.layoutId"
          :page-validation-message="validationMessage"
          class="min-h-0 flex-1"
        />
      </div>
    </template>
  </UDashboardPanel>
</template>
