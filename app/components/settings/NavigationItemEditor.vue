<script setup lang="ts">
import type { PublicNavigationLeaf } from '~~/shared/site-presentation'
import { menuDestinationChoices, menuDestinationValue } from '~/utils/site-setup'

const model = defineModel<PublicNavigationLeaf>({ required: true })
const { data: options, pending, error, refresh } = useSiteMenuSourceOptions()
const choices = computed(() => [
  ...menuDestinationChoices(options.value ?? { schemas: [], pages: [] }),
  { label: 'Content item', value: 'content', icon: 'i-lucide-file-text' },
  { label: 'External URL', value: 'external', icon: 'i-lucide-arrow-up-right' }
])
const destination = computed({
  get: () => menuDestinationValue(model.value.destination) ?? model.value.destination.type,
  set(value: string) {
    const choice = choices.value.find(item => item.value === value)
    if (!choice) return
    if ('destination' in choice) {
      model.value.destination = { ...choice.destination }
      if (!model.value.label) model.value.label = choice.label.slice(0, 80)
    } else if (value === 'external') {
      model.value.destination = { type: 'external', url: '', newWindow: false }
    } else {
      model.value.destination = { type: 'content', schemaKey: '', contentId: '' }
    }
  }
})
const collection = computed(() => model.value.destination.type === 'content' ? model.value.destination.schemaKey : '')
const items = ref<Array<{ id: string, title: string | null }>>([])
const cursor = ref<string | null>(null)
const loading = ref(false)
const failed = ref(false)
async function loadItems() {
  const key = collection.value
  loading.value = true
  failed.value = false
  try {
    const result = await $fetch<{ items: typeof items.value, nextCursor: string | null }>(`/api/content/${encodeURIComponent(key)}`, {
      query: { status: 'published', limit: 50, cursor: cursor.value ?? undefined }
    })
    if (key !== collection.value) return
    items.value.push(...result.items)
    cursor.value = result.nextCursor
  } catch {
    if (key === collection.value) failed.value = true
  } finally {
    if (key === collection.value) loading.value = false
  }
}
watch(collection, (key) => {
  items.value = []
  cursor.value = null
  if (import.meta.client && key) loadItems()
}, { immediate: true })
function changeCollection(schemaKey: string) {
  model.value.destination = { type: 'content', schemaKey, contentId: '' }
}
function chooseItem(contentId: string) {
  model.value.destination = { type: 'content', schemaKey: collection.value, contentId }
  if (!model.value.label) model.value.label = items.value.find(item => item.id === contentId)?.title?.slice(0, 80) || ''
}
</script>

<template>
  <div class="grid min-w-0 gap-3 sm:grid-cols-2">
    <UFormField label="Label" class="min-w-0">
      <UInput v-model="model.label" class="w-full" maxlength="80" placeholder="About" />
    </UFormField>
    <UFormField label="Destination" class="min-w-0">
      <USelectMenu v-model="destination" :items="choices" value-key="value" :loading="pending" class="w-full" placeholder="Choose a link" />
    </UFormField>
    <UButton v-if="error" color="neutral" variant="outline" @click="refresh()">Retry destinations</UButton>
    <template v-if="model.destination.type === 'content'">
      <UFormField label="Collection" class="min-w-0">
        <USelectMenu :model-value="collection" :items="options?.schemas ?? []" value-key="schemaKey" class="w-full" placeholder="Choose a collection" @update:model-value="changeCollection" />
      </UFormField>
      <UFormField label="Published item" class="min-w-0">
        <USelectMenu
          :model-value="model.destination.contentId" :items="items.map(item => ({ value: item.id, label: item.title || 'Untitled' }))"
          value-key="value" class="w-full" :loading="loading" :disabled="!collection" placeholder="Choose an item" @update:model-value="chooseItem"
        />
        <UButton v-if="cursor || failed" :loading="loading" variant="link" @click="loadItems">{{ failed ? 'Retry' : 'Load more' }}</UButton>
      </UFormField>
    </template>
    <template v-if="model.destination.type === 'external'">
      <UFormField label="External URL" class="min-w-0 sm:col-span-2">
        <UInput v-model="model.destination.url" type="url" class="w-full" placeholder="https://example.com" />
      </UFormField>
      <USwitch v-model="model.destination.newWindow" label="Open in a new window" class="sm:col-span-2" />
    </template>
  </div>
</template>
