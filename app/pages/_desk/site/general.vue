<script setup lang="ts">
import {
  defaultSitePresentation, sitePresentationPatchSchema, SITE_NEUTRAL_COLORS, SITE_PRIMARY_COLORS,
  SITE_THEME_PRESETS, siteThemePresetTokens, type SiteThemePreset
} from '~~/shared/site-presentation'
import { applySiteGeneralServerSections, type SiteGeneralDraftSection } from '~/utils/site-general-drafts'

definePageMeta({ layout: 'desk' })

const toast = useToast()
const { confirm } = useConfirmDialog()
const route = useRoute()
const {
  data: mode, enabled, status: modeStatus, error: modeError, refresh: refreshMode, saving: modeSaving, saveEnabled
} = useSiteModeSettings()
const { data, pending, error, refresh, saving, savePatch } = await useSitePresentationSettings()
const state = reactive(defaultSitePresentation())
const sections: SiteGeneralDraftSection[] = ['general', 'shell', 'appearance', 'footer']
const changed = computed(() => sections.filter(key => data.value && stableStringify(state[key]) !== stableStringify(data.value.value[key])))
const isDirty = computed(() => changed.value.length > 0)
const modeReady = computed(() => modeStatus.value === 'success' && !!mode.value && !modeError.value)
const builtIn = computed(() => modeReady.value && !enabled.value)
const busy = computed(() => pending.value || saving.value || modeSaving.value)
const footerOpen = ref(false)
const appearanceOpen = ref(false)
const message = ref('')
const languages = [
  { label: 'English', value: 'en' }, { label: '한국어', value: 'ko' }, { label: '한국어 (대한민국)', value: 'ko-KR' },
  { label: '日本語', value: 'ja' }, { label: '中文', value: 'zh' }, { label: 'Español', value: 'es' },
  { label: 'Français', value: 'fr' }, { label: 'Deutsch', value: 'de' }
]
const languageOptions = computed(() => languages.some(item => item.value === state.general.locale)
  ? languages
  : [...languages, { label: state.general.locale, value: state.general.locale }])
const images = [
  { key: 'logoAssetId', label: 'Header logo', icon: 'i-lucide-image' },
  { key: 'faviconAssetId', label: 'Browser icon', icon: 'i-lucide-app-window' },
  { key: 'socialImageAssetId', label: 'Shared link image', icon: 'i-lucide-share-2' }
] as const
const selectedImage = ref<typeof images[number]>()
const presetItems = Object.entries(SITE_THEME_PRESETS).map(([value, preset]) => ({ label: preset.label, value }))

useUnsavedNavigationGuard(isDirty)
function reset() {
  if (data.value) applySiteGeneralServerSections(state, toRaw(data.value.value), sections)
  message.value = ''
}
reset()
onMounted(() => {
  footerOpen.value = route.hash === '#built-in-footer'
  appearanceOpen.value = route.hash === '#built-in-appearance'
})
async function retry() {
  await refresh()
  reset()
}
async function save() {
  if (!isDirty.value || busy.value) return
  if (changed.value.includes('appearance') && !builtIn.value) {
    message.value = 'Site features changed. Reload before editing the built-in theme.'
    return
  }
  const patch = sitePresentationPatchSchema.safeParse(Object.fromEntries(changed.value.map(key => [key, state[key]])))
  if (!patch.success) {
    const issue = patch.error.issues[0]!
    if (issue.path[0] === 'footer') footerOpen.value = true
    message.value = issue.path[0] === 'footer' ? 'Check the name and destination of each footer link.' : issue.message
    return
  }
  try {
    await savePatch(patch.data)
    reset()
    toast.add({ title: 'Site settings saved', color: 'success' })
  } catch (err: any) {
    message.value = err?.data?.statusMessage || 'Could not save site settings. Try again.'
  }
}

async function changeMode(value: boolean) {
  if (!modeReady.value || busy.value || isDirty.value) return
  if (!value && !await confirm({
    title: 'Turn off site features?',
    body: 'The site will use the built-in layout and appearance. Your content, menus and designs will be kept.',
    confirmLabel: 'Turn off', confirmColor: 'warning'
  })) return
  try {
    await saveEnabled(value)
    toast.add({ title: value ? 'Site features enabled' : 'Site features disabled', color: 'success' })
  } catch (err: any) {
    toast.add({ title: 'Could not change site features', description: err?.data?.statusMessage, color: 'error' })
  }
}

function addLink() {
  state.footer.links.push({ id: `footer-${crypto.randomUUID?.() || Date.now().toString(36)}`, label: '', destination: { type: 'home' } })
}
</script>

<template>
  <SiteAdminSection section="general" title="Site settings">
    <template #actions>
      <UButton v-if="isDirty" aria-label="Discard changes" icon="i-lucide-undo-2" color="neutral" variant="ghost" :disabled="busy" @click="reset">
        <span class="hidden sm:inline">Discard</span>
      </UButton>
      <UButton type="submit" form="site-settings" :disabled="!isDirty || busy || !!error" :loading="saving">Save changes</UButton>
    </template>

    <UAlert v-if="error" title="Could not load site settings" color="error" variant="subtle">
      <template #actions><UButton :loading="pending" @click="retry">Retry</UButton></template>
    </UAlert>
    <USkeleton v-else-if="!data" class="h-64" />
    <template v-else>
      <UAlert v-if="data.malformedStoredValue" title="Some stored settings are invalid. Saving will replace them." color="warning" variant="subtle" />
      <UAlert v-if="message" :title="message" color="error" variant="subtle" class="sticky top-0 z-10" close @update:open="message = ''" />
      <div class="mx-auto grid max-w-5xl items-start gap-8 lg:grid-cols-[1.2fr_1fr] xl:gap-16">
        <form id="site-settings" class="min-w-0" @submit.prevent="save">
          <fieldset :disabled="busy" class="min-w-0 space-y-5">
            <legend class="mb-4 font-semibold text-highlighted">Site identity</legend>
            <div class="grid gap-4 sm:grid-cols-[3fr_2fr]">
              <UFormField label="Site name" required>
                <UInput v-model="state.general.siteName" class="w-full" required maxlength="120" />
              </UFormField>
              <UFormField label="Language" required>
                <USelectMenu
                  v-model="state.general.locale" :items="languageOptions" value-key="value" class="w-full"
                  :search-input="{ placeholder: 'Language or code (ko-KR)' }" create-item
                  @create="state.general.locale = $event.trim()"
                />
              </UFormField>
            </div>
            <UFormField label="Description" :hint="`${state.general.description.length}/320`">
              <UTextarea v-model="state.general.description" class="w-full" :rows="3" maxlength="320" placeholder="What will visitors find here?" />
            </UFormField>
            <section>
              <h2 class="mb-1 font-semibold text-highlighted">Images</h2>
              <div v-for="image in images" :key="image.key" class="flex items-center gap-3 border-b border-default py-3">
                <div class="grid size-10 shrink-0 place-items-center overflow-hidden rounded-md bg-muted">
                  <img v-if="state.general[image.key] && !data.missingAssetIds.includes(state.general[image.key]!)" :src="`/assets/${state.general[image.key]}/raw`" class="size-10 object-contain" alt="">
                  <UIcon v-else :name="image.icon" class="size-5 text-muted" />
                </div>
                <div class="flex-1 text-sm font-medium">
                  {{ image.label }}
                  <p v-if="state.general[image.key] && data.missingAssetIds.includes(state.general[image.key]!)" class="text-xs text-warning">Image unavailable</p>
                </div>
                <UButton v-if="state.general[image.key]" :aria-label="`Remove ${image.label}`" color="neutral" variant="ghost" size="sm" icon="i-lucide-x" @click="state.general[image.key] = null" />
                <UButton :aria-label="`Choose ${image.label}`" size="sm" color="neutral" variant="outline" @click="selectedImage = image">
                  {{ state.general[image.key] ? 'Change' : 'Choose' }}
                </UButton>
              </div>
            </section>
            <section id="site-features" class="space-y-3">
              <UAlert v-if="modeError" title="Could not check site features" color="error" variant="subtle">
                <template #actions><UButton @click="refreshMode()">Retry</UButton></template>
              </UAlert>
              <USkeleton v-else-if="!modeReady" class="h-12" />
              <template v-else>
                <UAlert v-if="mode?.malformedStoredValue" title="Site features are off because the stored setting is invalid." color="warning" />
                <USwitch
                  :model-value="enabled" label="Site features" :disabled="isDirty || busy" :loading="modeSaving"
                  :description="isDirty ? 'Save or discard changes to switch site features.' : 'Use custom layouts, menus and themes on your public site.'"
                  :ui="{ root: 'flex-row-reverse justify-between', wrapper: 'ms-0 me-3' }"
                  @update:model-value="changeMode"
                />
                <UButton v-if="enabled" to="/_desk/site" color="neutral" variant="link" size="sm" class="p-0" trailing-icon="i-lucide-arrow-right">Edit layout and navigation</UButton>
              </template>
            </section>
            <details v-if="builtIn" id="built-in-appearance" :open="appearanceOpen" class="border-t border-default pt-4">
              <summary class="cursor-pointer text-sm font-medium">Built-in appearance</summary>
              <div class="mt-4 grid grid-cols-2 gap-4">
                <UFormField label="Style">
                  <USelect :model-value="state.appearance.preset" :items="presetItems" class="w-full" @update:model-value="Object.assign(state.appearance, siteThemePresetTokens($event as SiteThemePreset))" />
                </UFormField>
                <UFormField label="Color mode"><USelect v-model="state.appearance.colorMode" :items="['system', 'light', 'dark']" class="w-full" /></UFormField>
                <UFormField label="Primary"><USelect v-model="state.appearance.primaryColor" :items="[...SITE_PRIMARY_COLORS]" class="w-full" /></UFormField>
                <UFormField label="Neutral"><USelect v-model="state.appearance.neutralColor" :items="[...SITE_NEUTRAL_COLORS]" class="w-full" /></UFormField>
                <UFormField label="Type scale"><USelect v-model="state.appearance.typographyScale" :items="['compact', 'default', 'relaxed']" class="w-full" /></UFormField>
                <UFormField label="Corners"><USelect v-model="state.appearance.radius" :items="['none', 'sm', 'md', 'lg']" class="w-full" /></UFormField>
              </div>
            </details>
            <details class="border-t border-default pt-4">
              <summary class="cursor-pointer text-sm font-medium">Built-in layout</summary>
              <div class="mt-4 grid gap-4 sm:grid-cols-2">
                <UFormField label="Content width"><USelect v-model="state.shell.width" :items="['default', 'wide', 'centered']" class="w-full" /></UFormField>
                <UFormField label="Header"><USelect v-model="state.shell.headerVariant" :items="['standard', 'centered', 'minimal']" class="w-full" /></UFormField>
                <USwitch v-model="state.shell.showDeskLink" label="Show Desk link" />
                <USwitch v-model="state.shell.showColorMode" label="Show color mode" />
              </div>
            </details>
            <details id="built-in-footer" :open="footerOpen" @toggle="footerOpen = ($event.target as HTMLDetailsElement).open" class="border-t border-default pt-4">
              <summary class="cursor-pointer text-sm font-medium">Built-in footer</summary>
              <div class="mt-4 space-y-4">
                <UFormField label="Footer style"><USelect v-model="state.footer.variant" :items="['route', 'simple', 'links']" class="w-full" /></UFormField>
                <UFormField label="Copyright"><UInput v-model="state.footer.copyright" class="w-full" maxlength="200" :placeholder="`© ${new Date().getFullYear()} ${state.general.siteName}`" /></UFormField>
                <USwitch v-model="state.footer.showRoute" label="Show current path" />
                <div v-for="(link, index) in state.footer.links" :key="link.id" class="flex items-start gap-2 border-t border-default pt-3">
                  <SettingsNavigationItemEditor v-model="state.footer.links[index]!" class="flex-1" />
                  <UButton class="mt-6" icon="i-lucide-trash-2" color="neutral" variant="ghost" :aria-label="`Remove footer link ${index + 1}`" @click="state.footer.links.splice(index, 1)" />
                </div>
                <UButton icon="i-lucide-plus" color="neutral" variant="outline" :disabled="state.footer.links.length >= 8" @click="addLink">Add footer link</UButton>
              </div>
            </details>
          </fieldset>
        </form>
        <SiteIdentityPreview :general="state.general" :missing="data.missingAssetIds" />
      </div>
      <UModal :open="!!selectedImage" :title="selectedImage?.label" @update:open="selectedImage = undefined">
        <template #body>
          <CmsAssetPicker v-if="selectedImage" :model-value="null" image-only label="Choose an image" @update:model-value="state.general[selectedImage.key] = $event; selectedImage = undefined" />
        </template>
      </UModal>
    </template>
  </SiteAdminSection>
</template>
