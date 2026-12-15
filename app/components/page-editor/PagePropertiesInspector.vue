<script setup lang="ts">
import { normalizePagePath } from '~~/shared/public-routing'

const publicPath = defineModel<string>('publicPath', { default: '' })
const description = defineModel<string>('description', { default: '' })
const socialImageAssetId = defineModel<string>('socialImageAssetId', { default: '' })
const layoutId = defineModel<string | null>('layoutId', { default: null })

const props = defineProps<{
  disabled?: boolean
  publishedLayoutId?: string | null
  hasPublishedRevision?: boolean
}>()

const pathError = computed(() => {
  if (!publicPath.value.trim()) return
  try {
    normalizePagePath(publicPath.value)
    return undefined
  } catch (error) {
    return error instanceof Error ? error.message : 'Invalid path'
  }
})

const layoutDescription = computed(() => {
  return props.hasPublishedRevision && layoutId.value !== (props.publishedLayoutId ?? null)
    ? 'Layout changes apply on publish.'
    : undefined
})

const socialImageAsset = computed<string | null>({
  get: () => socialImageAssetId.value || null,
  set: value => { socialImageAssetId.value = value || '' }
})
</script>

<template>
  <section aria-label="Page properties" class="flex h-full min-h-0 flex-col">
    <div class="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
      <UFormField label="SEO description">
        <UTextarea
          v-model="description"
          class="w-full"
          :rows="3"
          :maxlength="320"
          autoresize
          :disabled="disabled"
        />
      </UFormField>

      <UFormField label="Canonical path" :error="pathError">
        <UInput v-model="publicPath" placeholder="/about or /user/[username]" class="w-full" :disabled="disabled" />
      </UFormField>

      <LayoutAssignmentSelect
        v-model="layoutId"
        label="Page Layout"
        :description="layoutDescription"
        placeholder="Inherit the Site default Layout"
        :disabled="disabled"
      />

      <div class="space-y-1">
        <CmsAssetPicker
          v-model="socialImageAsset"
          label="Social image"
          :disabled="disabled"
        />
      </div>
    </div>
  </section>
</template>
