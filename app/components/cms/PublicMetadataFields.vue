<script setup lang="ts">
const title = defineModel<string>('title', { default: '' })
const description = defineModel<string>('description', { default: '' })
const imageAssetId = defineModel<string>('imageAssetId', { default: '' })
const structuredDataType = defineModel<string>('structuredDataType', { default: '' })
const socialImage = computed<string | null>({
  get: () => imageAssetId.value || null,
  set: value => { imageAssetId.value = value || '' }
})
const schemaDefaultValue = '__schema_default__'
const structuredDataTypeValue = computed({
  get: () => structuredDataType.value || schemaDefaultValue,
  set: value => {
    structuredDataType.value = value === schemaDefaultValue ? '' : value
  }
})

defineProps<{ disabled?: boolean }>()

const structuredDataTypes = [
  { label: 'Schema default', value: schemaDefaultValue },
  { label: 'Web page', value: 'WebPage' },
  { label: 'Article', value: 'Article' },
  { label: 'Blog posting', value: 'BlogPosting' },
  { label: 'News article', value: 'NewsArticle' },
  { label: 'Product', value: 'Product' }
]
</script>

<template>
  <details class="border-t border-default">
    <summary class="cursor-pointer py-4 text-sm font-medium text-highlighted">Search and sharing</summary>
    <div class="grid gap-4 md:grid-cols-2">
      <UFormField label="SEO title">
        <UInput v-model="title" maxlength="120" placeholder="Use the mapped public title" class="w-full" :disabled="disabled" />
      </UFormField>

      <UFormField label="Structured data type">
        <USelect
          v-model="structuredDataTypeValue"
          :items="structuredDataTypes"
          value-key="value"
          label-key="label"
          class="w-full"
          :disabled="disabled"
        />
      </UFormField>

      <UFormField label="SEO description" class="md:col-span-2">
        <UTextarea
          v-model="description"
          maxlength="320"
          :rows="3"
          autoresize
          placeholder="Use the mapped description or site default"
          class="w-full"
          :disabled="disabled"
        />
      </UFormField>

      <CmsAssetPicker v-model="socialImage" label="Social image" :disabled="disabled" class="md:col-span-2" />
    </div>
  </details>
</template>
