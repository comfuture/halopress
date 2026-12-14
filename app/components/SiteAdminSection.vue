<script setup lang="ts">
import type { SiteAdminSectionId } from '~~/shared/site-admin-sections'

const props = defineProps<{
  section: SiteAdminSectionId
  title: string
  workspace?: boolean
}>()

const {
  data: modeData,
  enabled,
  pending,
  status,
  error,
  refresh
} = useSiteMode()
const verifyingMode = computed(() => (
  pending.value
  || (!error.value && (status.value === 'idle' || !modeData.value))
))
const generalSection = computed(() => props.section === 'general')

defineSlots<{
  title?: () => unknown
  actions?: () => unknown
  default?: () => unknown
}>()
</script>

<template>
  <UDashboardPanel :id="`desk-site-${section}`" :ui="workspace ? { body: 'p-0 sm:p-0 gap-0' } : undefined">
    <template #header>
      <DeskNavbar :title="title">
        <template v-if="$slots.title && enabled" #title><slot name="title" /></template>
        <template v-if="$slots.actions && (generalSection || (enabled && !verifyingMode && !error))" #actions>
          <slot name="actions" />
        </template>
      </DeskNavbar>
    </template>

    <template #body>
      <div :class="workspace && enabled ? 'flex min-h-0 flex-1 flex-col' : ['mx-auto w-full space-y-4 pb-4', section === 'overview' ? 'max-w-screen-2xl' : 'max-w-6xl']">
        <div v-if="!generalSection && verifyingMode" class="space-y-3" aria-busy="true" aria-label="Loading Site mode">
          <USkeleton class="h-24 w-full" />
          <USkeleton class="h-40 w-full" />
        </div>

        <UAlert
          v-else-if="!generalSection && error"
          title="Site mode could not be verified"
          :description="error.statusMessage || 'Site tools remain unavailable until the current mode can be verified.'"
          color="error"
          variant="subtle"
          icon="i-lucide-shield-alert"
        >
          <template #actions>
            <UButton color="neutral" variant="outline" icon="i-lucide-rotate-cw" @click="refresh()">
              Try again
            </UButton>
            <UButton to="/_desk/site/general" icon="i-lucide-settings">
              Open Site Settings
            </UButton>
          </template>
        </UAlert>

        <UAlert
          v-else-if="!generalSection && !enabled"
          title="Site features are disabled"
          description="Enable Site features in Settings, then choose a layout and add your content. Your existing site and CMS content are preserved."
          color="neutral"
          variant="subtle"
          icon="i-lucide-circle-off"
        >
          <template #actions>
            <UButton to="/_desk/site/general" icon="i-lucide-settings">
              Open Site Settings
            </UButton>
          </template>
        </UAlert>

        <slot v-else />
      </div>
    </template>
  </UDashboardPanel>
</template>
