<script setup lang="ts">
const props = defineProps<{
  docked: boolean
  collapsed: boolean
  minWidth: number
  maxWidth: number
}>()
const open = defineModel<boolean>('open', { required: true })
defineEmits<{ closed: [] }>()

const preferredWidth = ref(props.minWidth)
const width = computed(() => Math.min(preferredWidth.value, props.maxWidth))
function resize(value: number) {
  preferredWidth.value = Math.max(props.minWidth, Math.min(props.maxWidth, value))
}

function startResize(event: PointerEvent) {
  if (event.button !== 0 || !event.isPrimary) return
  const handle = event.currentTarget as HTMLElement
  handle.setPointerCapture(event.pointerId)
}

function dragResize(event: PointerEvent) {
  const handle = event.currentTarget as HTMLElement
  if (handle.hasPointerCapture(event.pointerId)) {
    resize(Math.round(handle.parentElement!.getBoundingClientRect().right - event.clientX))
  }
}
</script>

<template>
  <aside
    v-if="docked && !collapsed" aria-label="Layout editor panel"
    class="relative flex min-h-0 shrink-0 flex-col border-l border-muted bg-default"
    :style="{ width: width + 'px' }"
  >
    <div
      role="separator" aria-orientation="vertical" aria-label="Resize Layout editor panel" tabindex="0"
      :aria-valuenow="width" :aria-valuemin="minWidth" :aria-valuemax="maxWidth"
      class="absolute inset-y-0 -left-1 z-10 w-2 cursor-col-resize touch-none select-none outline-none hover:bg-primary/25 focus-visible:bg-primary/50 active:bg-primary/50"
      @pointerdown="startResize" @pointermove="dragResize"
      @keydown.left.prevent="resize(width + 16)" @keydown.right.prevent="resize(width - 16)"
      @keydown.home.prevent="resize(minWidth)" @keydown.end.prevent="resize(maxWidth)"
    />
    <slot />
  </aside>
  <USlideover
    v-else-if="!docked" v-model:open="open" title="Layout editor" side="right"
    :ui="{
      content: 'w-[calc(100%-2rem)] max-w-xs sm:max-w-xs',
      body: 'min-h-0 overflow-hidden p-0 sm:p-0',
      overlay: 'bg-black/20'
    }"
    data-layout-mobile-inspector
    @after:leave="$emit('closed')"
  >
    <template #body><slot /></template>
  </USlideover>
</template>
