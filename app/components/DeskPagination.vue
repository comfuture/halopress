<script setup lang="ts">
const page = defineModel<number>({ required: true })
defineProps<{ pending: boolean, hasMore?: boolean }>()
</script>

<template>
  <nav v-if="page > 1 || hasMore" class="flex items-center justify-end gap-2" aria-label="Pagination">
    <UButton aria-label="Previous page" icon="i-lucide-chevron-left" color="neutral" variant="ghost" :disabled="pending || page === 1" @click="page--" />
    <span class="text-sm" aria-live="polite">{{ page }}</span>
    <UButton aria-label="Next page" icon="i-lucide-chevron-right" color="neutral" variant="ghost" :disabled="pending || !hasMore" @click="page++" />
  </nav>
</template>
