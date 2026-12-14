<script setup lang="ts">
import type { ContentList } from '~~/shared/content-list'

const props = defineProps<{ list: ContentList, insert?: boolean }>()
const emit = defineEmits<{ insert: [after: number] }>()
const html = ref('')
const message = ref('')
const request = useRequestFetch()
useHead({ link: [{ rel: 'stylesheet', href: '/branding/content-lists.css' }] })

watch(() => props.list, (list, _, onCleanup) => {
  if (import.meta.server) return
  html.value = ''
  message.value = ''
  const controller = new AbortController()
  const timer = setTimeout(async () => {
    try {
      const result = await request<{ html: string }>('/api/preview/content-list', {
        method: 'POST', body: list, signal: controller.signal
      })
      if (!controller.signal.aborted) html.value = result.html
    } catch (error: any) {
      if (!controller.signal.aborted) message.value = error?.data?.statusMessage || 'Unable to preview this list.'
    }
  }, 230)
  onCleanup(() => {
    clearTimeout(timer)
    controller.abort()
  })
}, { immediate: true, deep: true })

// Only the authenticated server projection is rendered here. Insertion buttons
// are local to Desk and never serialized as part of the source document.
const root = ref<HTMLElement>()
watch(html, async () => {
  await nextTick()
  if (!root.value) return
  root.value.querySelectorAll('a').forEach((link) => {
    link.tabIndex = -1
  })
  if (!props.insert) return
  root.value.querySelectorAll(':scope > .halo-feed > .halo-feed-body > .halo-story').forEach((row, index) => {
    const add = document.createElement('button')
    add.type = 'button'
    add.textContent = '+ Insert after ' + (index + 1)
    add.className = 'block w-full border-y border-dashed border-default text-xs py-2 text-muted hover:text-primary'
    add.onclick = () => emit('insert', index + 1)
    row.after(add)
  })
})
</script>

<template>
  <p v-if="message" class="text-warning text-sm" role="status">{{ message }}</p>
  <USkeleton v-else-if="!html" class="h-16 w-full" />
  <!-- eslint-disable-next-line vue/no-v-html -->
  <div v-else ref="root" @click.prevent v-html="html" />
</template>
