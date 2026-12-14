<script setup lang="ts">
import type { BreadcrumbItem } from '@nuxt/ui'

definePageMeta({
  layout: 'desk'
})

const route = useRoute()
const schemaKey = computed(() => String(route.params.schemaKey))

const [schemaResult, permissionResult] = await Promise.all([
  useFetch<any>(() => `/api/schema/${schemaKey.value}/active`),
  useFetch<any>(() => `/api/schema/${schemaKey.value}/permission`)
])
const { data: schema } = schemaResult
const { data: permission } = permissionResult

const breadcrumbItems = computed<BreadcrumbItem[]>(() => ([
  { label: schema.value?.title || schemaKey.value, icon: 'i-lucide-files', to: `/_desk/content/${schemaKey.value}` },
  { label: 'New' }
]))

const state = reactive({
  content: contentDraft(schema.value?.registry?.fields),
  seoTitle: '',
  seoDescription: '',
  seoImageAssetId: '',
  structuredDataType: ''
})

function seoPayload() {
  return {
    title: state.seoTitle || undefined,
    description: state.seoDescription || undefined,
    imageAssetId: state.seoImageAssetId || undefined,
    structuredDataType: state.structuredDataType || undefined
  }
}

const contentFormRef = ref<any>(null)

function buildContentSnapshot() {
  return {
    content: state.content,
    seo: seoPayload()
  }
}

if (!schema.value?.registry || !permission.value) {
  throw createError({ statusCode: 404, statusMessage: 'Collection unavailable' })
}
const { action, isDirty, create } = useCreateDocument({
  endpoint: `/api/content/${schemaKey.value}`,
  destination: `/_desk/content/${schemaKey.value}`,
  snapshot: buildContentSnapshot,
  validate: () => contentFormRef.value.validate()
})
const canWrite = computed(() => !!permission.value && (permission.value.canWrite || permission.value.canAdmin))
const canPublishPermission = computed(() => !!permission.value && (permission.value.canPublish || permission.value.canAdmin))
const canSaveDraft = computed(() => canWrite.value && isDirty.value && !action.value)
const canPublish = computed(() => canWrite.value && canPublishPermission.value && isDirty.value && !action.value)

</script>

<template>
  <UDashboardPanel id="desk-content-new">
    <template #header>
      <DeskNavbar
        :title="`New ${schema?.title || schemaKey}`"
      >
        <template #title>
          <UBreadcrumb :items="breadcrumbItems" />
        </template>

        <template #actions>
          <CmsEditorActions
            :show-save-draft="canWrite"
            :can-save-draft="canSaveDraft"
            :saving-draft="action === 'save'"
            :show-publish="canPublishPermission"
            :can-publish="canPublish"
            :publishing="action === 'publish'"
            @save-draft="canSaveDraft && create('save')"
            @publish="canPublish && create('publish')"
          />
        </template>
      </DeskNavbar>
    </template>

    <template #body>
      <div class="mx-auto w-full max-w-4xl space-y-6" :inert="!!action">
        <CmsContentForm
          v-if="schema?.registry"
          ref="contentFormRef"
          :schema="schema"
          :model="state.content"
          :disabled="!canWrite"
          class="shrink-0"
        />

        <CmsPublicMetadataFields
          v-model:title="state.seoTitle"
          v-model:description="state.seoDescription"
          v-model:image-asset-id="state.seoImageAssetId"
          v-model:structured-data-type="state.structuredDataType"
          :disabled="!canWrite"
        />
      </div>
    </template>
  </UDashboardPanel>
</template>
