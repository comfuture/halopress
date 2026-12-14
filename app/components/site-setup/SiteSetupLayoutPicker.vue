<script setup lang="ts">
import type { LayoutPresetKey } from '~~/shared/site-layout'
import { availableStarterName, matchesStarterLayout, starterLayouts } from '~/utils/site-setup'

const props = defineProps<{ templateMenuId?: string }>()
const emit = defineEmits<{ saved: [], preview: [selection: string] }>()
const toast = useToast()
const { data, pending, error, refresh, createLayout } = useLayoutResources()
const { data: assignment, pending: assignmentPending, error: assignmentError, refresh: refreshAssignment, saveLayoutAssignment } = useSiteLayoutAssignmentSettings()
const selection = ref('')
const applying = ref(false)
const saveError = ref('')
const resources = computed(() => data.value?.items ?? [])
const current = computed(() => resources.value.find(item => item.id === assignment.value?.storedLayoutId))
const ready = computed(() => resources.value.filter(item => item.status === 'ready'))
const loading = computed(() => pending.value || assignmentPending.value)
const unavailable = computed(() => Boolean(error.value || assignmentError.value) || !data.value || !assignment.value)
const currentChoice = computed(() => {
  const resource = current.value
  if (!resource) return 'built-in'
  const starter = starterLayouts.find(item => matchesStarterLayout(resource, item.key))
  return starter ? `preset:${starter.key}` : `saved:${resource.id}`
})
const selected = computed(() => selection.value || currentChoice.value)
// The empty initial selection previews the persisted site default. Emitting
// from SSR child setup would change parent markup before client hydration.
watch(selection, value => emit('preview', value))
const selectionItems = computed(() => [
  starterLayouts.map(starter => ({ label: starter.label, value: `preset:${starter.key}`, icon: starter.icon })),
  ready.value.filter(resource => !starterLayouts.some(starter => matchesStarterLayout(resource, starter.key)))
    .map(resource => ({ label: resource.name, value: `saved:${resource.id}`, icon: 'i-lucide-panels-top-left' })),
  [{ label: 'Built-in layout', value: 'built-in', icon: 'i-lucide-layout-template' }]
].filter(group => group.length))
const changed = computed(() => selected.value !== currentChoice.value)
const mainMenu = computed(() => {
  if (current.value?.status !== 'ready') return 'global-navigation'
  const elements = current.value.document.elements
  return [props.templateMenuId, 'global-navigation'].find(id => id && elements.some(element => element.type === 'menu' && element.props.menuSetId === id))
})
defineExpose({ mainMenu })

async function apply() {
  if (unavailable.value || applying.value || !changed.value) return
  applying.value = true
  saveError.value = ''
  try {
    let layoutId: string | null = null
    if (selected.value.startsWith('preset:')) {
      const key = selected.value.slice(7) as LayoutPresetKey
      const starter = starterLayouts.find(item => item.key === key)!
      const existing = resources.value.find(item => matchesStarterLayout(item, key))
      const resource = existing ?? await createLayout({ name: availableStarterName(starter.label, resources.value), presetKey: key })
      layoutId = resource.id
    } else if (selected.value.startsWith('saved:')) {
      layoutId = selected.value.slice(6)
    }
    await saveLayoutAssignment(layoutId)
    selection.value = ''
    emit('saved')
    toast.add({ title: 'Layout applied', color: 'success' })
  } catch (error: any) {
    saveError.value = error?.data?.statusMessage || 'Could not apply the layout. Your current layout is still selected. Try again.'
  } finally {
    applying.value = false
  }
}
</script>

<template>
  <section class="min-w-0 space-y-2" aria-labelledby="site-layout-heading">
    <h2 id="site-layout-heading" class="sr-only">Choose a layout</h2>
    <div v-if="loading" aria-busy="true" aria-label="Loading layouts"><USkeleton class="h-8 w-64" /></div>
    <div v-else-if="unavailable" class="flex flex-wrap items-center gap-3 text-sm">
      <span class="text-error" role="alert">Layouts could not be loaded.</span>
      <UButton color="neutral" variant="link" size="sm" @click="refresh(); refreshAssignment()">Try again</UButton>
    </div>
    <template v-else>
      <div class="flex flex-wrap items-center gap-2">
        <UFormField label="Layout" orientation="horizontal" :ui="{ root: 'flex items-center gap-3', container: 'mt-0' }">
          <USelectMenu :model-value="selected" :items="selectionItems" value-key="value" :search-input="false" placeholder="Choose a layout" :disabled="applying" class="w-52 sm:w-60" @update:model-value="selection = $event" />
        </UFormField>
        <UButton v-if="changed" size="sm" :loading="applying" icon="i-lucide-check" @click="apply">Apply layout</UButton>
        <UBadge v-if="changed" color="neutral" variant="subtle">Preview</UBadge>
        <UButton v-if="!changed && current?.status === 'ready'" :to="`/_desk/site/layouts/${encodeURIComponent(current.id)}`" class="hidden sm:inline-flex" size="sm" icon="i-lucide-sliders-horizontal" color="neutral" variant="ghost">Customize</UButton>
      </div>
      <p v-if="assignment?.malformedStoredValue || (assignment?.storedLayoutId && current?.status !== 'ready')" class="text-sm text-warning" role="alert">The selected layout needs repair. Choose another layout to continue.</p>
      <p v-if="current?.status === 'ready' && !mainMenu" class="text-sm text-muted">This layout has custom navigation. Add the main menu in Customize to use your main navigation links.</p>
      <p v-if="saveError" class="text-sm text-error" role="alert">{{ saveError }}</p>
    </template>
  </section>
</template>
