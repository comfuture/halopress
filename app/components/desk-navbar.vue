<script setup lang="ts">
defineProps<{
  title: string
}>()

defineSlots<{
  actions?: () => any
  title?: () => any
  leading?: () => any
}>()
</script>

<template>
  <UDashboardNavbar>
    <template #left>
      <slot name="leading">
        <UDashboardSidebarCollapse />
      </slot>
      <h1 :class="$slots.title ? 'sr-only' : 'truncate font-semibold text-highlighted'">{{ title }}</h1>
      <div v-if="$slots.title" class="min-w-0">
        <slot name="title" />
      </div>
    </template>

    <template #right>
      <div class="flex items-center gap-1.5 justify-end">
        <slot name="actions" />
      </div>
    </template>
  </UDashboardNavbar>
</template>
