<script setup lang="ts">
definePageMeta({ layout: 'desk' })

const route = useRoute()
const advanced = [
  { label: 'Authentication', icon: 'i-lucide-key-round', detail: 'Google sign-in', to: '/_desk/settings/authentication' },
  { label: 'Operations', icon: 'i-lucide-activity', detail: 'Publishing and search', to: '/_desk/settings/operations' }
]
</script>

<template>
  <SettingsShell>
    <SettingsMembershipPanel :scroll-to-invitations="route.query.tab === 'invites'" />
    <section>
      <h2 class="mb-2 font-semibold text-highlighted">Advanced</h2>
      <NuxtLink v-for="item in advanced" :key="item.to" :to="item.to" class="flex items-center gap-3 border-b border-default py-4 text-sm hover:text-primary">
        <UIcon :name="item.icon" class="size-5 text-muted" />
        <span class="flex flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <span class="font-medium">{{ item.label }}</span>
          <span class="text-muted">{{ item.detail }}</span>
        </span>
        <UIcon name="i-lucide-chevron-right" class="size-4 text-muted" />
      </NuxtLink>
    </section>
  </SettingsShell>
</template>
