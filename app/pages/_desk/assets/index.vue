<script setup lang="ts">
definePageMeta({
  layout: 'desk'
})

const toast = useToast()
const locale = useDisplayLocale()
const timeZone = useDisplayTimeZone()
const pageNumber = ref(1)
const { data, pending, error, refresh } = useFetch<{ hasMore: boolean, items: Array<{ id: string; kind: string; status: string; mimeType: string; sizeBytes: number; createdAt: string }> }>('/api/assets/list', { query: computed(() => ({ limit: 30, offset: (pageNumber.value - 1) * 30 })) })
const formatCreatedAt = (value: string) => formatDateTime(value, locale.value, { timeZone: timeZone.value })

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes)) return ''
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = Math.max(0, bytes)
  let i = 0
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024
    i++
  }
  const text = value >= 10 || i === 0 ? value.toFixed(0) : value.toFixed(1)
  return `${text} ${units[i]}`
}

const uploadOpen = ref(false)
const uploading = ref(false)
const files = ref<File[] | null>(null)

watch(uploadOpen, (open) => {
  if (!open) files.value = null
})

watch(files, async (selected) => {
  if (!selected || !selected.length || uploading.value) return

  uploading.value = true
  try {
    for (const f of selected) {
      const form = new FormData()
      form.append('file', f, f.name)
      await $fetch<{ assetId: string }>('/api/assets/upload', { method: 'POST', body: form })
    }
    toast.add({ title: 'Upload complete', color: 'success' })
    uploadOpen.value = false
  } catch (err: any) {
    toast.add({ title: 'Upload failed', description: err?.statusMessage || 'Error', color: 'error' })
  } finally {
    if (pageNumber.value === 1) await refresh()
    else pageNumber.value = 1
    uploading.value = false
    files.value = null
  }
})
</script>

<template>
  <UDashboardPanel id="desk-assets">
    <template #header>
      <DeskNavbar title="Assets">
        <template #actions>
          <UModal v-model:open="uploadOpen" title="Upload assets"
            :ui="{ footer: 'justify-end' }">
            <UButton icon="i-lucide-plus" color="primary">
              Upload
            </UButton>
            <template #body>
              <UFileUpload v-model="files" multiple accept="image/*" label="Upload images" :disabled="uploading" :interactive="!uploading"
                class="w-full min-h-32" />
              <p v-if="uploading" class="text-xs text-muted mt-2">
                Uploading…
              </p>
            </template>
            <template #footer>
              <UButton color="neutral" variant="outline" :disabled="uploading" @click="uploadOpen = false;">
                Close
              </UButton>
            </template>
          </UModal>
        </template>
      </DeskNavbar>
    </template>

    <template #body>
      <USkeleton v-if="pending" class="h-40" aria-label="Loading assets" />
      <UAlert v-else-if="error" title="Unable to load assets" color="error"><template #actions><UButton variant="soft" @click="refresh()">Retry</UButton></template></UAlert>
      <UEmpty v-else-if="!data?.items.length" title="No assets" icon="i-lucide-image" variant="naked" />
      <div v-else class="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
        <div v-for="a in data.items" :key="a.id" class="min-w-0">
          <NuxtLink :to="`/_desk/assets/${a.id}`" :aria-label="`Open ${a.kind} ${a.id}`" class="flex aspect-4/3 items-center justify-center overflow-hidden rounded-md bg-muted hover:ring-2 hover:ring-primary">
            <AssetImage v-if="a.kind === 'image'" :src="`/assets/${a.id}/raw`" alt="" preset="card" class="size-full object-contain" />
            <UIcon v-else name="i-lucide-file" class="size-8 text-muted" />
          </NuxtLink>
          <div class="flex items-center justify-between gap-2 pt-1">
            <span class="truncate text-xs text-muted" :title="formatCreatedAt(a.createdAt)">{{ a.mimeType }} · {{ formatBytes(a.sizeBytes) }}</span>
            <AssetActions :asset="a" :assets="data.items" variant="menu" @updated="refresh()" @deleted="refresh()" />
          </div>
        </div>
      </div>
      <DeskPagination v-model="pageNumber" :pending="pending" :has-more="data?.hasMore" />
    </template>
  </UDashboardPanel>
</template>
