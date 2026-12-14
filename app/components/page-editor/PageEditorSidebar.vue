<script setup lang="ts">
const open = defineModel<boolean>('open', { required: true })
defineProps<{ desktop: boolean, onCloseAutoFocus: (event: Event) => void }>()
</script>

<template>
  <aside v-if="desktop && open" class="flex min-h-0 flex-col border-l border-muted bg-default" aria-label="Page editor panel">
    <slot />
  </aside>
  <USlideover
    v-else-if="!desktop"
    v-model:open="open"
    title="Page editor"
    side="right"
    :content="{ onCloseAutoFocus }"
    :ui="{ body: 'p-0 sm:p-0 min-h-0' }"
  >
    <template #body><slot /></template>
  </USlideover>
</template>
