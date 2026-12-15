<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { PublicationState } from '~~/server/cms/publication'

const props = withDefaults(defineProps<{
  parentLabel: string
  parentTo: string
  title: string
  dirty: boolean
  publicationState?: PublicationState
  previewTo?: string
  canSaveDraft: boolean
  savingDraft: boolean
  showSaveDraft?: boolean
  canPublish: boolean
  publishing: boolean
  showPublish?: boolean
  menuItems?: DropdownMenuItem[][]
  menuLoading?: boolean
}>(), {
  publicationState: 'never-published',
  showSaveDraft: true,
  showPublish: true,
  menuItems: () => [],
  menuLoading: false
})

defineEmits<{
  saveDraft: []
  publish: []
}>()

const previewOpen = ref(false)

const status = computed(() => {
  if (props.publicationState === 'deleted') return 'Deleted'
  if (props.savingDraft) return 'Saving…'
  if (props.publishing) return 'Publishing…'
  if (props.dirty) return 'Unsaved changes'
  if (props.publicationState === 'published-with-draft') return 'Unpublished changes'
  if (props.publicationState === 'published') return 'Published'
  if (props.publicationState === 'unpublished') return 'Unpublished'
  return 'Draft'
})
</script>

<template>
  <UDashboardNavbar
    class="px-2 sm:px-5"
    :ui="{ left: 'gap-1 sm:gap-2', right: 'gap-0.5 sm:gap-1' }"
  >
    <template #left>
      <UDashboardSidebarCollapse color="neutral" variant="ghost" />
      <span class="mx-1 hidden h-4 border-s border-default sm:block" aria-hidden="true" />
      <NuxtLink
        :to="parentTo" :aria-label="parentLabel"
        class="flex size-8 shrink-0 items-center justify-center rounded-md text-sm text-muted hover:text-highlighted focus-visible:outline-primary sm:size-auto sm:max-w-48 sm:shrink"
      >
        <UIcon name="i-lucide-chevron-left" class="size-5 sm:hidden" />
        <span class="hidden truncate sm:block">{{ parentLabel }}</span>
      </NuxtLink>
      <UIcon name="i-lucide-chevron-right" class="hidden size-3.5 shrink-0 text-dimmed sm:block" />
      <h1 class="truncate text-sm font-semibold text-highlighted" :title="title">{{ title }}</h1>
    </template>

    <template #right>
      <span role="status" :title="status" class="me-1 flex items-center gap-2 whitespace-nowrap text-xs text-muted sm:me-3">
        <span class="size-1.5 rounded-full" :class="dirty ? 'bg-warning' : publicationState === 'published' ? 'bg-success' : 'bg-dimmed'" />
        <span class="sr-only sm:not-sr-only">{{ status }}</span>
      </span>
      <UTooltip v-if="previewTo" text="Preview draft">
        <UButton
          color="neutral" variant="ghost" icon="i-lucide-eye" aria-label="Preview draft"
          @click="previewOpen = true"
        />
      </UTooltip>
      <UTooltip v-if="showSaveDraft" text="Save Draft">
        <UButton
          color="neutral" variant="ghost" icon="i-lucide-save" aria-label="Save Draft"
          :loading="savingDraft" :disabled="!canSaveDraft" @click="$emit('saveDraft')"
        />
      </UTooltip>
      <UDropdownMenu
        v-if="menuItems.length" :items="menuItems" :content="{ align: 'end' }" :ui="{ content: 'w-48' }"
      >
        <template #content-top>
          <div class="border-b border-muted px-2 py-1.5 text-xs text-muted sm:hidden">{{ status }}</div>
        </template>
        <UTooltip text="More actions">
          <UButton
            color="neutral" variant="ghost" icon="i-lucide-ellipsis" aria-label="More actions"
            :loading="menuLoading"
          />
        </UTooltip>
      </UDropdownMenu>
      <UButton
        v-if="showPublish" label="Publish" class="ms-1 sm:ms-2 sm:px-4"
        :loading="publishing" :disabled="!canPublish" @click="$emit('publish')"
      />
    </template>
  </UDashboardNavbar>

  <UModal
    v-if="previewTo"
    v-model:open="previewOpen"
    fullscreen
    title="Preview draft"
    description="Private preview"
    :ui="{ body: 'p-0 overflow-hidden' }"
  >
    <template #body>
      <iframe
        :src="previewTo"
        title="Preview draft"
        class="block h-full min-h-0 w-full border-0 bg-default"
      />
    </template>
  </UModal>
</template>
