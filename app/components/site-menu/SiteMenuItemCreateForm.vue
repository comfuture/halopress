<script setup lang="ts">
import type { FormErrorEvent, FormSubmitEvent } from '@nuxt/ui'

import {
  isSiteMenuDynamicItem,
  siteMenuChildSchema,
  type SiteMenuChild,
  type SiteMenuSourceOptionsResponse
} from '~~/shared/site-menu'

const props = defineProps<{
  formId: string
  draft: SiteMenuChild
  itemKind: SiteMenuCreateItemKind
  allowDynamic: boolean
  options?: SiteMenuSourceOptionsResponse | null
  optionsPending?: boolean
  optionsError?: boolean
}>()
const emit = defineEmits<{
  submit: [event: FormSubmitEvent<SiteMenuChild>]
  error: [event: FormErrorEvent]
  selectKind: [kind: SiteMenuCreateItemKind]
  updateDraft: [draft: SiteMenuChild]
}>()

const kindItems = computed(() => [
  { label: 'A single link', value: 'static' },
  ...(props.allowDynamic
    ? [
        { label: 'Recent stories from a collection', value: 'schemaQuery' },
        { label: 'Pages in a section', value: 'pagePrefix' }
      ]
    : [])
])
</script>

<template>
  <UForm
    :id="formId"
    :schema="siteMenuChildSchema"
    :state="draft"
    :loading-auto="false"
    class="space-y-5"
    @submit="emit('submit', $event)"
    @error="emit('error', $event)"
  >
    <details :open="itemKind !== 'static'" class="border-t border-default pt-3">
      <summary class="cursor-pointer text-sm font-medium text-muted">Advanced · automatic links</summary>
      <p class="mt-3 mb-4 text-sm leading-relaxed text-muted">Usually, a single link to a page or collection is all you need. Use automatic links when a menu should list recent stories or pages and update itself as you publish.</p>
      <UFormField label="What should readers see?" required>
      <USelect
        :model-value="itemKind"
        :items="kindItems"
        value-key="value"
        class="w-full"
        data-menu-item-kind
        @update:model-value="emit('selectKind', $event as SiteMenuCreateItemKind)"
      />
      </UFormField>

    <UAlert
      v-if="!allowDynamic"
      title="Automatic list limit reached"
      description="This menu has reached its automatic list limit. You can still add single links."
      color="warning"
      variant="subtle"
      icon="i-lucide-info"
    />

    <SiteMenuSourceEditor
      v-if="isSiteMenuDynamicItem(draft)"
      :model-value="draft"
      path-prefix="create"
      :options="options"
      :options-pending="optionsPending"
      :options-error="optionsError"
      autofocus
      @update:model-value="emit('updateDraft', $event)"
    />
    </details>
    <SiteMenuItemEditor
      v-if="!isSiteMenuDynamicItem(draft)"
      :model-value="draft"
      path-prefix="create"
      autofocus-label
      @update:model-value="emit('updateDraft', $event)"
    />
  </UForm>
</template>
