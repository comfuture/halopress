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
  <section aria-label="Site preview" class="relative">
    <div class="absolute right-2 top-2 z-10 flex items-center gap-2 bg-default/90">
      <span v-if="loading" class="px-2 text-xs text-muted" role="status">Loading…</span>
      <UButton icon="i-lucide-rotate-cw" aria-label="Reload site preview" color="neutral" variant="ghost" size="sm" @click="refreshKey++" />
    </div>
    <iframe ref="frame" :src="source" title="Interactive site layout preview" class="h-[calc(100dvh-12rem)] min-h-96 w-full border border-default bg-default" @load="loading = false" />
  </section>
</template>
