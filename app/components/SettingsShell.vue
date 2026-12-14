<script setup lang="ts">
defineProps<{ title?: string }>()
</script>

<template>
  <UDashboardPanel id="desk-settings">
    <template #header>
      <DeskNavbar :title="title || 'Settings'">
        <template v-if="title" #title>
          <UBreadcrumb :items="[{ label: 'Settings', to: '/_desk/settings' }, { label: title }]" />
        </template>
      </DeskNavbar>
    </template>
    <template #body>
      <main class="mx-auto w-full max-w-3xl space-y-6 pb-10">
        <slot />
      </main>
    </template>
  </UDashboardPanel>
</template>
