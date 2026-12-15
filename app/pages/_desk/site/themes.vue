<script setup lang="ts">
import {
  SITE_THEME_FONT_OPTIONS, adaptLegacyAppearanceToSiteTheme, defaultSiteTheme, siteThemeAccessibilityWarnings,
  siteThemeSchema, type SiteTheme, type SiteThemeColorMode
} from '~~/shared/site-theme'
import { SITE_THEME_PRESETS, siteThemePresetTokens, type SiteThemePreset } from '~~/shared/site-presentation'

definePageMeta({ layout: 'desk' })

const toast = useToast()
const { confirm } = useConfirmDialog()
const { data, pending, error, refresh, saving, saveTheme } = await useSiteThemeSettings()
const working = ref<SiteTheme>(defaultSiteTheme())
const baseline = ref(stableStringify(working.value))
const revision = ref('')
const mode = ref<SiteThemeColorMode>('light')
const tab = ref('colors')
const conflict = ref(false)
const previewOpen = ref(false)
const isDirty = computed(() => stableStringify(working.value) !== baseline.value)
const repair = computed(() => data.value?.malformedStoredValue || data.value?.legacyAppearanceMalformed)
const parsed = computed(() => siteThemeSchema.safeParse(working.value))
const preview = computed<SiteTheme>(previous => parsed.value.success
  ? parsed.value.data
  : previous ?? defaultSiteTheme())
const warnings = computed(() => siteThemeAccessibilityWarnings(preview.value))
const colors = computed(() => working.value.colors[mode.value])
const disabled = computed(() => saving.value || pending.value || !!error.value || !data.value)
useUnsavedNavigationGuard(isDirty)

function reset() {
  if (!data.value) return
  working.value = structuredClone(toRaw(data.value.value))
  baseline.value = stableStringify(working.value)
  revision.value = data.value.revision
  mode.value = working.value.colorMode === 'dark' ? 'dark' : 'light'
  conflict.value = false
}
reset()
async function reload() {
  if (isDirty.value && !await confirm({
    title: 'Load the published theme?', body: 'Your unsaved changes will be lost.', confirmLabel: 'Discard changes', confirmColor: 'warning'
  })) return
  await refresh()
  if (!error.value) reset()
}
async function publish() {
  if (disabled.value || !parsed.value.success || conflict.value) return
  try {
    await saveTheme(parsed.value.data, revision.value)
    const selectedMode = mode.value
    reset()
    mode.value = selectedMode
    toast.add({ title: 'Theme published', color: 'success' })
  } catch (err: any) {
    conflict.value = err?.statusCode === 409 || err?.status === 409
    if (!conflict.value) toast.add({ title: 'Could not publish theme', description: err?.data?.statusMessage, color: 'error' })
  }
}

const modes = [{ label: 'Light', value: 'light', icon: 'i-lucide-sun' }, { label: 'Dark', value: 'dark', icon: 'i-lucide-moon' }]
const visitorModes = [{ label: 'System', value: 'system', icon: 'i-lucide-monitor' }, ...modes]
const tabs = [
  { label: 'Colors', value: 'colors' },
  { label: 'Typography', value: 'type' },
  { label: 'Layout', value: 'layout' }
]
const fields = [
  { key: 'primary', label: 'Primary' }, { key: 'secondary', label: 'Secondary' },
  { key: 'background', label: 'Background' }, { key: 'text', label: 'Text' },
  { key: 'neutral', label: 'Neutral' }, { key: 'success', label: 'Success' },
  { key: 'info', label: 'Info' }, { key: 'warning', label: 'Warning' }, { key: 'error', label: 'Error' }
] as const
const extraColors = ref(false)
const fonts = [...SITE_THEME_FONT_OPTIONS]
const presets = computed(() => (Object.keys(SITE_THEME_PRESETS) as SiteThemePreset[]).map(key => {
  const theme = adaptLegacyAppearanceToSiteTheme({ ...siteThemePresetTokens(key), colorMode: working.value.colorMode })
  const palette = theme.colors[mode.value]
  return { key, label: SITE_THEME_PRESETS[key].label, theme, swatches: [palette.primary, palette.secondary, palette.neutral, palette.text] }
}))
function applyPreset(theme: SiteTheme) {
  working.value = structuredClone(toRaw(theme))
}
function setVisitorMode(value: string) {
  if (value !== 'system' && value !== 'light' && value !== 'dark') return
  working.value.colorMode = value
  if (value !== 'system') mode.value = value
}
</script>

<template>
  <SiteAdminSection section="themes" title="Appearance">
    <template #actions>
      <UButton v-if="isDirty" aria-label="Discard changes" icon="i-lucide-undo-2" color="neutral" variant="ghost" :disabled="disabled" @click="reset">
        <span class="hidden sm:inline">Discard</span>
      </UButton>
      <UButton class="lg:hidden" icon="i-lucide-eye" aria-label="Preview theme" color="neutral" variant="ghost" :disabled="disabled" @click="previewOpen = true" />
      <UButton :disabled="disabled || (!isDirty && !repair) || !parsed.success || conflict" :loading="saving" @click="publish">Publish</UButton>
    </template>
    <UAlert v-if="error" title="Could not load the theme" color="error" variant="subtle">
      <template #actions><UButton :loading="pending" @click="reload">Retry</UButton></template>
    </UAlert>
    <USkeleton v-else-if="!data" class="h-64" />
    <template v-else>
      <UAlert v-if="repair" title="Stored theme data is invalid. Publishing will replace it with the current preview." color="warning" variant="subtle" />
      <UAlert v-if="conflict" title="Someone else published a theme. Your changes are still here." color="warning" variant="subtle">
        <template #actions><UButton :loading="pending" @click="reload">Load published theme</UButton></template>
      </UAlert>
      <div class="mx-auto grid max-w-5xl items-start gap-10 lg:grid-cols-2 xl:gap-16">
        <fieldset :disabled="disabled" class="min-w-0 space-y-5">
          <legend class="mb-3 font-semibold text-highlighted">Presets</legend>
          <div class="grid grid-cols-3 gap-2">
            <button
              v-for="preset in presets" :key="preset.key" type="button"
              class="flex flex-col items-center gap-2 rounded-lg border border-default py-3 text-sm font-medium hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/5"
              :aria-pressed="stableStringify(working) === stableStringify(preset.theme)" @click="applyPreset(preset.theme)"
            >
              <span class="flex -space-x-1">
                <span v-for="(color, i) in preset.swatches" :key="i" class="size-5 rounded-full ring-2 ring-default" :style="{ backgroundColor: color }" />
              </span>
              {{ preset.label }}
            </button>
          </div>
          <UFormField label="Default for visitors" class="flex flex-wrap items-center justify-between gap-2" :ui="{ container: 'mt-0' }">
            <USelect :model-value="working.colorMode" :items="visitorModes" class="w-36" @update:model-value="setVisitorMode" />
          </UFormField>
          <UTabs v-model="tab" :items="tabs" variant="link" :content="false" aria-label="Theme settings" />
          <UAlert v-if="!parsed.success" :title="parsed.error.issues[0]?.message" description="Preview shows the last valid style." color="error" variant="subtle" />
          <section v-if="tab === 'colors'" class="space-y-4">
            <div class="flex items-center justify-between gap-2">
              <h2 class="font-medium text-highlighted">Palette</h2>
              <UTabs v-model="mode" :items="modes" size="sm" :content="false" aria-label="Edit palette" />
            </div>
            <div class="grid grid-cols-2 gap-4">
              <UFormField v-for="field in fields.slice(0, extraColors ? fields.length : 4)" :key="field.key" :label="field.label">
                <UInput v-model="colors[field.key]" maxlength="7" class="w-full font-mono" :ui="{ leading: 'pointer-events-auto' }">
                  <template #leading>
                    <input
                      :value="preview.colors[mode][field.key]" type="color" :aria-label="`Pick ${field.label}`"
                      class="size-5 cursor-pointer overflow-hidden rounded ring ring-default [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-0"
                      @input="colors[field.key] = ($event.target as HTMLInputElement).value"
                    >
                  </template>
                </UInput>
              </UFormField>
            </div>
            <UButton :aria-expanded="extraColors" color="neutral" variant="link" class="px-0" :trailing-icon="extraColors ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'" @click="extraColors = !extraColors">
              Neutral and status colors
            </UButton>
          </section>
          <section v-else-if="tab === 'type'" class="grid grid-cols-2 gap-4">
            <UFormField label="Heading font"><USelect v-model="working.typography.headingFontFamily" :items="fonts" class="w-full" /></UFormField>
            <UFormField label="Body font"><USelect v-model="working.typography.bodyFontFamily" :items="fonts" class="w-full" /></UFormField>
            <SiteThemeMeasure v-model="working.typography.lineHeightHeading" label="Heading line height" :min="1" :max="1.6" :step="0.05" />
            <SiteThemeMeasure v-model="working.typography.lineHeightBody" label="Body line height" :min="1.2" :max="2" :step="0.05" />
            <SiteThemeMeasure v-model="working.typography.fontSizeBase" label="Base size" :min="14" :max="20" unit="px" />
          </section>
          <section v-else class="grid grid-cols-2 gap-4">
            <SiteThemeMeasure v-model="working.content.maxWidth" label="Page width" :min="32" :max="120" unit="rem" />
            <SiteThemeMeasure v-model="working.content.textWidth" label="Text width" :min="24" :max="80" unit="rem" />
            <SiteThemeMeasure v-model="working.spacing.block" label="Block spacing" :min="4" :max="64" unit="px" />
            <SiteThemeMeasure v-model="working.spacing.inline" label="Inline spacing" :min="4" :max="64" unit="px" />
            <h2 class="col-span-2 font-medium text-highlighted">Corner radius</h2>
            <SiteThemeMeasure v-model="working.radii.control" label="Controls" :min="0" :max="32" unit="px" />
            <SiteThemeMeasure v-model="working.radii.sm" label="Small" :min="0" :max="32" unit="px" />
            <SiteThemeMeasure v-model="working.radii.md" label="Medium" :min="0" :max="32" unit="px" />
            <SiteThemeMeasure v-model="working.radii.lg" label="Large" :min="0" :max="32" unit="px" />
          </section>
          <details v-if="warnings.length" class="border-t border-default pt-4 text-sm text-muted">
            <summary class="cursor-pointer">Readability suggestions ({{ warnings.length }})</summary>
            <ul class="mt-3 list-disc space-y-1 pl-4"><li v-for="warning in warnings" :key="warning">{{ warning }}</li></ul>
          </details>
        </fieldset>
        <aside class="sticky top-0 hidden min-w-0 space-y-3 lg:block">
          <h2 class="font-semibold text-highlighted">Preview</h2>
          <SiteThemeArtifactPreview :theme="preview" :mode="mode" />
        </aside>
      </div>
      <UModal v-model:open="previewOpen" title="Preview">
        <template #body><SiteThemeArtifactPreview :theme="preview" :mode="mode" /></template>
      </UModal>
    </template>
  </SiteAdminSection>
</template>
