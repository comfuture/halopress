<script setup lang="ts">
import { embeddedPageSamples } from '~/editor/page/variables'
import type { ContentList } from '~~/shared/content-list'

const props = defineProps<{ list: ContentList }>()
const html = ref('')
const message = ref('')
const request = useRequestFetch()
useHead({ link: [{ rel: 'stylesheet', href: '/branding/content-lists.css' }] })

const samples = inject(embeddedPageSamples, null)
const query = computed(() => props.list.placements.some(slot => slot.kind === 'page') ? samples?.value : undefined)
watch([() => props.list, query], ([list, values], _, onCleanup) => {
  if (import.meta.server) return
  html.value = ''
  message.value = ''
  const controller = new AbortController()
  const timer = setTimeout(async () => {
    try {
      const result = await request<{ html: string }>('/api/preview/content-list', {
        method: 'POST', body: list, query: values, signal: controller.signal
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

</script>

<template>
  <p v-if="message" class="text-warning text-sm" role="status">{{ message }}</p>
  <USkeleton v-else-if="!html" class="h-16 w-full" />
  <!-- eslint-disable-next-line vue/no-v-html -->
  <div v-else inert class="min-w-0 max-w-full" v-html="html" />
</template>
