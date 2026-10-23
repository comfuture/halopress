<script setup lang="ts">
import type { SiteMenuAdminResource } from '~~/shared/site-menu'

const props = defineProps<{ selection: string, revision: number, menus: SiteMenuAdminResource[] }>()
const emit = defineEmits<{ editMenu: [menuId: string] }>()
const frame = useTemplateRef<HTMLIFrameElement>('frame')
const refreshKey = ref(0)
const source = computed(() => `/_preview/site?${new URLSearchParams({ selection: props.selection, revision: `${props.revision}-${refreshKey.value}` })}`)
const loading = ref(true)
watch(source, () => {
  loading.value = true
})
function receive(event: MessageEvent) {
  if (event.origin !== window.location.origin || event.source !== frame.value?.contentWindow) return
  if (event.data?.type !== 'halopress:edit-menu' || typeof event.data.menuId !== 'string') return
  if (props.menus.some(menu => menu.id === event.data.menuId)) emit('editMenu', event.data.menuId)
}
onMounted(() => window.addEventListener('message', receive))
onBeforeUnmount(() => window.removeEventListener('message', receive))
defineExpose({ focus: () => frame.value?.focus() })
</script>

<template>
  <section aria-labelledby="site-preview-heading">
    <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
      <h2 id="site-preview-heading" class="text-xs text-muted">Your site, in place <span class="ml-2 hidden sm:inline">· Click a navigation area to edit its links.</span></h2>
      <div class="flex items-center gap-2"><span v-if="loading" class="text-xs text-muted" role="status">Loading…</span><UButton icon="i-lucide-rotate-cw" aria-label="Reload site preview" color="neutral" variant="ghost" size="sm" @click="refreshKey++" /></div>
    </div>
    <iframe ref="frame" :src="source" title="Interactive site layout preview" class="h-[calc(100dvh-15rem)] min-h-96 w-full border border-default bg-default" @load="loading = false" />
  </section>
</template>
