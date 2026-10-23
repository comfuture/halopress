<script setup lang="ts">
import { DESK_COLOR_MODE_PREFERENCES } from '~~/shared/desk-preferences'

definePageMeta({ layout: 'desk' })

const { preference } = useDeskColorMode()
const colorModeItems = DESK_COLOR_MODE_PREFERENCES.map(mode => ({
  label: mode === 'system' ? 'System' : mode[0]!.toUpperCase() + mode.slice(1),
  value: mode
}))
</script>

<template>
  <SettingsShell
    section="preferences"
    title="Desk preferences"
  >
    <section class="max-w-3xl space-y-4" aria-labelledby="desk-appearance-heading">
      <h2 id="desk-appearance-heading" class="font-semibold text-highlighted">Appearance</h2>
      <UFormField label="Color mode">
        <USelect v-model="preference" :items="colorModeItems" value-key="value" class="w-full sm:max-w-xs" />
      </UFormField>
    </section>
  </SettingsShell>
</template>
