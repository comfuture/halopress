<script setup lang="ts">
import type { TemplateStatus } from '~~/shared/site-template'

definePageMeta({ layout: 'desk' })

const { data: menus, error: menusError } = useSiteMenusStatus()
const { data: templates } = useFetch<TemplateStatus>('/api/site/templates')
const active = computed(() => templates.value?.active)
const previewSelection = ref('')
const previewRevision = ref(0)
const picker = useTemplateRef('picker')
const selectedMenuId = ref('global-navigation')
const navigationDirty = ref(false)
const navigationBusy = ref(false)
const editorOpen = ref(false)
const preview = useTemplateRef('preview')
const { confirm } = useConfirmDialog()
async function selectMenu(menuId: string) {
  if (navigationBusy.value) return
  if (menuId !== selectedMenuId.value) {
    if (navigationDirty.value && !await confirm({ title: 'Switch navigation?', body: 'Discard unsaved changes to this menu?', confirmLabel: 'Discard changes', cancelLabel: 'Keep editing', confirmColor: 'warning' })) return
    navigationDirty.value = false
    selectedMenuId.value = menuId
  }
  editorOpen.value = true
}
async function setEditorOpen(open: boolean) {
  if (navigationBusy.value) return
  if (!open && navigationDirty.value && !await confirm({ title: 'Discard navigation changes?', body: 'Your saved site will stay as it was.', confirmLabel: 'Discard changes', cancelLabel: 'Keep editing', confirmColor: 'warning' })) return
  if (!open) navigationDirty.value = false
  editorOpen.value = open
}
async function templateChanged(status: TemplateStatus) {
  templates.value = status
  previewSelection.value = ''
  selectedMenuId.value = status.active?.menuId ?? 'global-navigation'
  await refreshNuxtData()
  previewRevision.value++
}
function navigationSaved() {
  navigationDirty.value = false
  previewRevision.value++
}
</script>

<template>
  <SiteAdminSection section="overview" title="Site">
    <template #actions><UButton to="/" target="_blank" icon="i-lucide-external-link" color="neutral" variant="outline">View site</UButton></template>
    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-default pb-3">
      <SiteSetupLayoutPicker :key="active?.token" ref="picker" :template-menu-id="active?.menuId" @preview="previewSelection = $event" @saved="previewRevision++" />
      <div class="flex flex-wrap items-center gap-1">
        <SiteSetupTemplates :status="templates" @changed="templateChanged" />
        <UButton v-if="active" :to="'/_desk/pages/' + active.homeId" color="neutral" variant="ghost" size="sm" icon="i-lucide-pencil" label="Edit homepage" />
        <UButton icon="i-lucide-menu" aria-label="Edit navigation" color="neutral" variant="outline" size="sm" :disabled="Boolean(menusError) || !menus" @click="selectMenu(picker?.mainMenu ?? 'global-navigation')"><span class="hidden sm:inline">Edit navigation</span></UButton>
        <UDropdownMenu :items="[
          { label: 'Manage layouts', icon: 'i-lucide-panels-top-left', to: '/_desk/site/layouts' },
          { label: 'Advanced menus', icon: 'i-lucide-list-tree', to: '/_desk/site/menus' }
        ]">
          <UButton icon="i-lucide-ellipsis" aria-label="More site tools" color="neutral" variant="ghost" size="sm" />
        </UDropdownMenu>
      </div>
    </div>
    <p v-if="menusError" role="alert" class="text-sm text-error">Navigation is unavailable. Reload the page to try again.</p>
    <SiteSetupPreview ref="preview" :selection="previewSelection" :revision="previewRevision" :menus="menus?.items ?? []" @edit-menu="selectMenu" />
    <USlideover :open="editorOpen" title="Navigation" :dismissible="!navigationBusy" :close="!navigationBusy" :ui="{ content: 'w-full sm:max-w-xl' }" @update:open="setEditorOpen" @after:leave="preview?.focus()">
      <template #body><SiteSetupNavigation v-if="editorOpen" :key="selectedMenuId" :menu-id="selectedMenuId" @dirty="navigationDirty = $event" @busy="navigationBusy = $event" @saved="navigationSaved" /></template>
    </USlideover>
  </SiteAdminSection>
</template>
