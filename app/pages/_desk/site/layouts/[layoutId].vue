<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import { ulid } from 'ulid'

import {
  canGroupLayoutType,
  deleteLayoutElement,
  type LayoutParent,
  duplicateLayoutElement,
  insertLayoutElement,
  layoutDuplicateSchema,
  layoutElementRegistry,
  layoutNameSchema,
  parseLayoutDocument,
  serializeLayoutDocument,
  type LayoutAdminResource,
  type LayoutDocument,
  type LayoutElement,
  layoutDocumentVersion,
  type LayoutIntro,
  type LayoutElementType,
  type LayoutRegionKey,
  type LayoutValidationIssue,
  type LayoutViewport
} from '~~/shared/site-layout'
import LayoutCanvas from '~/components/layout-editor/LayoutCanvas.vue'
import LayoutPanelHost from '~/components/layout-editor/LayoutPanelHost.vue'
import LayoutEditorPanel from '~/components/layout-editor/LayoutEditorPanel.vue'
import type { LayoutEditorDropPayload } from '~/utils/layout-editor'

definePageMeta({ layout: 'desk' })

const route = useRoute()
const toast = useToast()
const { confirm } = useConfirmDialog()
const {
  data,
  pending,
  status,
  error,
  initialLoad,
  loadLayout,
  saveLayout,
  renameLayout,
  duplicateLayout,
  deleteLayout,
  saving,
  renaming,
  duplicating,
  deleting
} = useLayoutResources()
const {
  data: menuData,
  pending: menuPending
} = useSiteMenusStatus()

const layoutId = computed(() => {
  const value = route.params.layoutId
  return Array.isArray(value) ? value[0] || '' : String(value || '')
})
const sourceResource = computed(() => data.value?.items.find(layout => layout.id === layoutId.value) ?? null)
const missingResource = computed(() => status.value === 'success' && Boolean(data.value) && !sourceResource.value)

const workingId = ref('')
const workingName = ref('')
const baselineName = ref('')
const workingRevision = ref(0)
const baselineDocument = ref('')
const history = shallowRef<LayoutEditorHistory | null>(null)
const workingUsage = ref<LayoutAdminResource['usage']>([])
const workingCanDelete = ref(false)
const repairResource = ref<Extract<LayoutAdminResource, { status: 'repair-required' }> | null>(null)
const validationIssues = ref<LayoutValidationIssue[]>([])
const staleConflict = ref<{ currentRevision: number, updatedBy: string | null } | null>(null)
const mode = ref<'edit' | 'preview'>('edit')
const viewport = ref<LayoutViewport>('desktop')
const activePanel = ref<'elements' | 'inspector'>('elements')
const panelCollapsed = ref(false)
const drawerOpen = ref(false)
let focusAfterDrawer: (() => void) | undefined
const workspace = useTemplateRef('workspace')
const workspaceWidth = ref(0)
const minPanelWidth = 288
const maxPanelWidth = computed(() => Math.min(400, workspaceWidth.value - 768))
const docked = computed(() => maxPanelWidth.value >= minPanelWidth)
const announcement = ref('')
const canvas = ref<InstanceType<typeof LayoutCanvas>>()
const { data: sources } = useSiteMenuSourceOptions()
const pageId = ref(':empty')
const pages = computed(() => [
  { label: 'Page skeleton', value: ':empty' },
  ...(sources.value?.pages ?? []).map(page => ({ label: page.title, value: page.id }))
])
type Insertion = { layoutId: string, regionId: LayoutRegionKey, index: number, parent?: LayoutParent, parentId?: string, replaceId?: string, emptyId?: string }
const imageTarget = shallowRef<Insertion>()
const imageOpen = ref(false)
const imageId = ref<string | null>(null)
const imageAlt = ref('')
const duplicateOpen = ref(false)
const duplicateState = reactive({ name: '' })
const duplicateNameError = ref('')
const duplicateFormId = 'layout-resource-duplicate-form'
const pendingDuplicate = ref<{ resource: LayoutAdminResource, layoutId: string, token: number } | null>(null)
let latestSaveToken = 0
let latestRenameToken = 0
let latestReloadToken = 0
let latestDuplicateToken = 0

const document = computed(() => history.value?.current.document ?? null)
const selection = computed(() => history.value?.current.selection ?? { regionId: 'content' as LayoutRegionKey })
const currentSnapshot = computed(() => document.value ? serializeLayoutDocument(document.value) : '')
const documentDirty = computed(() => Boolean(document.value && currentSnapshot.value !== baselineDocument.value))
const nameDirty = computed(() => Boolean(workingId.value && workingName.value !== baselineName.value))
const isDirty = computed(() => documentDirty.value || nameDirty.value)
const currentResourceReady = computed(() => sourceResource.value?.status === 'ready'
  && Boolean(document.value)
  && isCurrentLayoutResourceReady(
    status.value,
    pending.value,
    Boolean(error.value),
    layoutId.value,
    sourceResource.value.id,
    workingId.value
  ))
const descriptors = computed(() => data.value?.elementDescriptors ?? [])
const missingMenuElements = computed(() => {
  if (!document.value || menuPending.value) return []
  const menuIds = new Set((menuData.value?.items ?? []).map(menu => menu.id))
  return document.value.elements.filter(element => element.type === 'menu' && !menuIds.has(element.props.menuSetId))
})
const busy = computed(() => saving.value || renaming.value || duplicating.value || deleting.value)

const { allowNextNavigation } = useUnsavedNavigationGuard(
  isDirty,
  'You have unsaved Layout changes. Leave and discard them?'
)

function loadWorkingResource(resource: LayoutAdminResource) {
  workingId.value = resource.id
  workingName.value = resource.name
  baselineName.value = resource.name
  workingRevision.value = resource.revision
  workingUsage.value = structuredClone(resource.usage)
  workingCanDelete.value = resource.canDelete
  validationIssues.value = []
  staleConflict.value = null
  if (resource.status === 'repair-required') {
    repairResource.value = structuredClone(resource)
    history.value = null
    baselineDocument.value = ''
    return
  }
  repairResource.value = null
  const previousSelection = history.value?.current.selection
  history.value = createLayoutEditorHistory(
    resource.document,
    previousSelection ?? { regionId: resource.document.grid.regions.find(region => region.id === 'content')?.id ?? resource.document.grid.regions[0]!.id }
  )
  baselineDocument.value = serializeLayoutDocument(resource.document)
}

await initialLoad()
watch([sourceResource, status, layoutId], ([resource, requestStatus, currentLayoutId]) => {
  if (requestStatus !== 'success') return
  if (!resource) {
    if (workingId.value && workingId.value !== currentLayoutId) {
      workingId.value = ''
      history.value = null
      repairResource.value = null
      baselineDocument.value = ''
    }
    return
  }
  if (workingId.value !== resource.id) loadWorkingResource(resource)
}, { immediate: true })

// Desk navigation can resize independently of the browser window.
watch(workspace, (element, _, onCleanup) => {
  if (!element) return
  const observer = new ResizeObserver(([entry]) => {
    if (entry) workspaceWidth.value = Math.floor(entry.contentRect.width)
  })
  observer.observe(element)
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })

watch(docked, (value) => {
  if (value) {
    drawerOpen.value = false
    // Docking can unmount the drawer before its leave animation finishes.
    if (focusAfterDrawer) handleDrawerClosed()
  }
})

onMounted(() => {
  if (window.innerWidth < 1024) viewport.value = window.innerWidth < 640 ? 'mobile' : 'tablet'
})

function setSelection(next: LayoutEditorSelection) {
  if (!history.value || !document.value) return
  history.value = {
    ...history.value,
    current: {
      document: history.value.current.document,
      selection: normalizeLayoutSelection(document.value, next)
    }
  }
}

function selectRegion(regionId: LayoutRegionKey) {
  setSelection({ regionId })
  activePanel.value = 'inspector'
  if (!docked.value) drawerOpen.value = true
}

function selectElement(elementId: string) {
  if (!document.value) return
  const element = selectedLayoutElement(document.value, elementId)
  if (!element) return
  setSelection({ regionId: element.region, elementId })
  activePanel.value = 'inspector'
  if (!docked.value && element.type !== 'paragraph' && element.type !== 'heading' && element.type !== 'page-content') drawerOpen.value = true
}

let lastTyping = 0
function canvasChange(next: LayoutDocument, nextSelection: LayoutEditorSelection) {
  const before = history.value
  const now = Date.now()
  if (!before) return
  const merge = nextSelection.elementId && nextSelection.elementId === before.current.selection.elementId
    && before.current.document.elements.length === next.elements.length && now - lastTyping < 600
  if (commitDocument(next, nextSelection)) {
    if (merge && history.value) history.value = { ...history.value, past: before.past }
    lastTyping = now
  }
}

function commitDocument(next: LayoutDocument, nextSelection: LayoutEditorSelection = selection.value) {
  if (!history.value) return false
  lastTyping = 0
  const parsed = parseLayoutDocument({ ...next, version: layoutDocumentVersion(next.elements, next.version) })
  if (!parsed.success) {
    validationIssues.value = parsed.issues
    toast.add({
      title: 'That Layout change is not valid',
      description: parsed.issues[0]?.message || 'Review the selected region or element.',
      color: 'warning'
    })
    return false
  }
  const nextHistory = commitLayoutEditorHistory(history.value, parsed.document, nextSelection)
  if (nextHistory === history.value) return false
  history.value = nextHistory
  validationIssues.value = []
  return true
}

function updateElement(elementId: string, nextProps: LayoutElement['props']) {
  if (!document.value) return
  const next = structuredClone(document.value)
  const element = next.elements.find(candidate => candidate.id === elementId)
  if (!element) return
  ;(element as LayoutElement).props = structuredClone(nextProps) as any
  commitDocument(next, { regionId: element.region, elementId })
}

async function moveElement(
  elementId: string,
  regionId: LayoutRegionKey,
  index: number,
  direction?: 'up' | 'down',
  parent?: LayoutParent
) {
  if (!document.value) return
  const before = document.value
  const next = moveLayoutElementOrNoop(before, elementId, regionId, index, parent)
  if (next === before || serializeLayoutDocument(next) === serializeLayoutDocument(before)) return
  if (!commitDocument(next, { regionId, elementId })) return
  const label = layoutElementRegistry[selectedLayoutElement(next, elementId)!.type].label
  announcement.value = `Moved ${label} to ${regionId.replaceAll('-', ' ')} position ${index + 1}.`
  if (direction) {
    await nextTick()
    focusLayoutMoveControl(elementId, direction)
  }
}

function duplicateElement(elementId: string) {
  if (!document.value) return
  try {
    const next = duplicateLayoutElement(document.value, elementId, `element-${ulid()}`)
    const source = selectedLayoutElement(document.value, elementId)!
    const siblings = layoutElementsInRegion(next, source.region, source.parent)
    const duplicate = siblings[siblings.findIndex(element => element.id === elementId) + 1]
    if (!duplicate) return
    commitDocument(next, { regionId: duplicate.region, elementId: duplicate.id })
    announcement.value = `Duplicated ${layoutElementRegistry[duplicate.type].label}.`
  } catch (mutationError: any) {
    toast.add({ title: 'Could not duplicate element', description: mutationError.message, color: 'warning' })
  }
}

function removeElement(elementId: string) {
  if (!document.value) return
  const nextSelection = nextLayoutSelectionAfterDelete(document.value, elementId)
  try {
    const next = deleteLayoutElement(document.value, elementId)
    if (commitDocument(next, nextSelection)) announcement.value = 'Layout updated.'
  } catch (mutationError: any) {
    toast.add({ title: 'Could not delete element', description: mutationError.message, color: 'warning' })
  }
}

function startPaletteDrag(event: DragEvent, type: LayoutElementType) {
  if (!event.dataTransfer || !document.value || !allowedLayoutRegions(document.value, type).length) return
  const payload: LayoutEditorDropPayload = { kind: 'palette', type }
  event.dataTransfer.effectAllowed = 'copy'
  event.dataTransfer.setData('application/x-halopress-layout-element', JSON.stringify(payload))
  event.dataTransfer.setData(`application/x-halopress-layout-palette-type-${type}`, '1')
  event.dataTransfer.setData('text/plain', `palette:${type}`)
}

function handleCanvasDrop(payload: LayoutEditorDropPayload, regionId: LayoutRegionKey, index: number, parent?: LayoutParent) {
  if (!document.value) return
  if (payload.kind === 'element') {
    const targetIndex = layoutElementDropIndex(document.value, payload.elementId, regionId, index, parent)
    moveElement(payload.elementId, regionId, targetIndex, undefined, parent)
    return
  }
  addBlock(payload.type, { layoutId: workingId.value, regionId, index, parent })
}

function insertAt(type: LayoutElementType, regionId: LayoutRegionKey, index: number, emptyId?: string, parent?: LayoutParent) {
  addBlock(type, { layoutId: workingId.value, regionId, index, emptyId, parent })
}

function requestElementAdd(type: LayoutElementType) {
  if (!document.value) return
  const regions = allowedLayoutRegions(document.value, type)
  const regionId = regions.includes(selection.value.regionId) ? selection.value.regionId : regions[0]
  if (!regionId) return
  const current = selectedLayoutElement(document.value, selection.value.elementId)
  const parent = current && regionId === current.region && canGroupLayoutType(type)
    ? current.type === 'grouper' || current.type === 'columns' ? { id: current.id, column: 0 } : current.parent
    : undefined
  const siblings = layoutElementsInRegion(document.value, regionId, parent)
  const selected = siblings.findIndex(item => item.id === selection.value.elementId)
  addBlock(type, { layoutId: workingId.value, regionId, parent, index: selected < 0 ? siblings.length : selected + 1 })
}

function requestIntro(parentId: string, type: LayoutIntro['type']) {
  const parent = document.value?.elements.find(item => item.id === parentId)
  if (!parent || (parent.type !== 'page-list' && parent.type !== 'table-of-contents')) return
  addBlock(type, { layoutId: workingId.value, parentId, regionId: parent.region, index: parent.props.intro?.length ?? 0 })
}

function chooseImage(id: string) {
  const image = document.value?.elements.find(item => item.id === id)
  if (image?.type !== 'image') return
  imageTarget.value = { layoutId: workingId.value, regionId: image.region, index: image.order, replaceId: id }
  imageId.value = image.props.assetId
  imageAlt.value = image.props.alt
  imageOpen.value = true
}

function addBlock(type: LayoutElementType, target: Insertion, assetId?: string) {
  const current = document.value
  if (!current || target.layoutId !== workingId.value) return
  if (type === 'image' && !assetId) {
    imageTarget.value = target
    imageId.value = null
    imageAlt.value = ''
    imageOpen.value = true
    return
  }
  const { regionId, index, parentId, replaceId } = target
  try {
    const id = replaceId || ulid()
    const image = { assetId: assetId!, alt: imageAlt.value }
    const element: LayoutElement = type === 'image'
      ? { type, id, region: regionId, order: 0, props: image }
      : createLayoutElement(type, regionId, id, menuData.value?.defaultMenuId)
    if (target.parent) element.parent = { ...target.parent }
    let next: LayoutDocument
    if (parentId) {
      next = structuredClone(current)
      const parent = next.elements.find(item => item.id === parentId)
      if (!parent || (parent.type !== 'page-list' && parent.type !== 'table-of-contents')) return
      if (element.type !== 'paragraph' && element.type !== 'heading' && element.type !== 'image') return
      parent.props.intro = [...(parent.props.intro ?? []), { type: element.type, props: element.props } as LayoutIntro]
    } else if (replaceId) {
      next = structuredClone(current)
      const previous = next.elements.find(item => item.id === replaceId)
      if (previous?.type !== 'image') return
      Object.assign(previous.props, image)
    } else {
      const empty = current.elements.find(item => item.id === target.emptyId)
      const source = empty && (empty.type === 'paragraph' || empty.type === 'heading') && !empty.props.text
        ? deleteLayoutElement(current, empty.id)
        : current
      next = insertLayoutElement(source, element, index)
    }
    if (!commitDocument(next, { regionId, elementId: parentId || id })) return
    activePanel.value = 'inspector'
    const focus = () => canvas.value?.focusBlock(parentId || id, parentId ? index : undefined)
    if (drawerOpen.value) {
      // Wait until the dialog releases its focus trap before placing the caret.
      focusAfterDrawer = focus
      drawerOpen.value = false
    } else {
      nextTick(focus)
    }
    announcement.value = `Added ${layoutElementRegistry[type].label}.`
  } catch (error: any) {
    toast.add({ title: 'Cannot insert block', description: error.message, color: 'warning' })
  }
}

function confirmImage() {
  if (!imageId.value || !imageTarget.value) return
  addBlock('image', imageTarget.value, imageId.value)
  imageOpen.value = false
}

function undo() {
  lastTyping = 0
  if (!history.value) return
  history.value = undoLayoutEditorHistory(history.value)
}

function redo() {
  lastTyping = 0
  if (!history.value) return
  history.value = redoLayoutEditorHistory(history.value)
}

function togglePanel() {
  if (mode.value !== 'edit') return
  if (docked.value) panelCollapsed.value = !panelCollapsed.value
  else drawerOpen.value = !drawerOpen.value
}

function handleDrawerClosed() {
  const focus = focusAfterDrawer
  if (!focus && docked.value) return
  focusAfterDrawer = undefined
  afterLayoutOverlayFocusRestored(() => {
    if (drawerOpen.value || mode.value !== 'edit') return
    if (focus) focus()
    else focusLayoutElement(selection.value.elementId)
  })
}

watch(mode, (nextMode) => {
  if (nextMode === 'preview') drawerOpen.value = false
})

function togglePreview() {
  mode.value = mode.value === 'edit' ? 'preview' : 'edit'
}

function setViewport(value: string) {
  viewport.value = value as LayoutViewport
}

defineShortcuts({
  meta_shift_p: () => { mode.value = mode.value === 'edit' ? 'preview' : 'edit' },
  meta_z: () => { if (mode.value === 'edit') undo() },
  meta_shift_z: () => { if (mode.value === 'edit') redo() }
})

async function save() {
  if (!document.value || !currentResourceReady.value || saving.value) return
  if (nameDirty.value) {
    toast.add({ title: 'Rename first', description: 'Apply the new name before saving document changes.', color: 'warning' })
    return
  }
  const request: LayoutMutationIdentity = {
    token: ++latestSaveToken,
    layoutId: workingId.value,
    revision: workingRevision.value,
    snapshot: currentSnapshot.value
  }
  validationIssues.value = []
  try {
    const resource = await saveLayout(request.layoutId, request.revision, structuredClone(document.value))
    if (!shouldApplyLayoutMutationResult(request, latestSaveToken, layoutId.value, workingId.value)
      || resource.status !== 'ready') return
    workingRevision.value = resource.revision
    baselineDocument.value = serializeLayoutDocument(resource.document)
    baselineName.value = resource.name
    staleConflict.value = null
    lastTyping = 0
    if (shouldReplaceLayoutDraft(request, currentSnapshot.value)) {
      history.value = createLayoutEditorHistory(resource.document, selection.value)
    }
    toast.add({ title: 'Layout saved', description: `Revision ${resource.revision}`, color: 'success', icon: 'i-lucide-check' })
  } catch (saveError: any) {
    if (!shouldApplyLayoutMutationResult(request, latestSaveToken, layoutId.value, workingId.value)) return
    staleConflict.value = layoutStaleConflictFromFetchError(saveError)
    validationIssues.value = layoutValidationIssuesFromFetchError(saveError)
    toast.add({
      title: staleConflict.value ? 'Layout changed elsewhere' : 'Could not save Layout',
      description: staleConflict.value
        ? 'Your local draft is preserved. Reload explicitly to discard it and use the latest revision.'
        : saveError?.data?.statusMessage || saveError?.statusMessage || validationIssues.value[0]?.message || 'Review the Layout and try again.',
      color: 'error'
    })
  }
}

async function rename() {
  if (!currentResourceReady.value || renaming.value || !nameDirty.value) return
  const parsedName = layoutNameSchema.safeParse(workingName.value)
  if (!parsedName.success) {
    toast.add({ title: 'Invalid Layout name', description: parsedName.error.issues[0]?.message, color: 'warning' })
    return
  }
  const request: LayoutMutationIdentity = {
    token: ++latestRenameToken,
    layoutId: workingId.value,
    revision: workingRevision.value,
    snapshot: parsedName.data
  }
  try {
    const resource = await renameLayout(request.layoutId, request.revision, parsedName.data)
    if (!shouldApplyLayoutMutationResult(request, latestRenameToken, layoutId.value, workingId.value)
      || resource.status !== 'ready'
      || !document.value) return
    const reconciliation = reconcileLayoutRenameState(workingName.value, request, resource, document.value)
    workingRevision.value = reconciliation.workingRevision
    workingName.value = reconciliation.workingName
    baselineName.value = reconciliation.baselineName
    baselineDocument.value = reconciliation.baselineDocument
    history.value = createLayoutEditorHistory(reconciliation.document, selection.value)
    staleConflict.value = null
    toast.add({ title: 'Layout renamed', color: 'success', icon: 'i-lucide-check' })
  } catch (renameError: any) {
    if (!shouldApplyLayoutMutationResult(request, latestRenameToken, layoutId.value, workingId.value)) return
    staleConflict.value = layoutStaleConflictFromFetchError(renameError)
    toast.add({
      title: staleConflict.value ? 'Layout changed elsewhere' : 'Could not rename Layout',
      description: staleConflict.value
        ? 'Your local draft is preserved. Reload explicitly to use the latest revision.'
        : renameError?.data?.statusMessage || renameError?.statusMessage || 'Choose another name and try again.',
      color: 'error'
    })
  }
}

async function reloadLatest() {
  if (!workingId.value) return
  if (isDirty.value) {
    const accepted = await confirm({
      title: 'Discard local Layout changes?',
      body: 'Reloading replaces this draft with the latest persisted revision.',
      confirmLabel: 'Reload latest'
    })
    if (!accepted) return
  }
  const request = { token: ++latestReloadToken, layoutId: workingId.value }
  try {
    const resource = await loadLayout(request.layoutId)
    if (request.token !== latestReloadToken || request.layoutId !== layoutId.value) return
    loadWorkingResource(resource)
    toast.add({ title: 'Latest Layout loaded', color: 'success', icon: 'i-lucide-rotate-cw' })
  } catch (reloadError: any) {
    toast.add({ title: 'Could not reload Layout', description: reloadError?.statusMessage || 'Try again.', color: 'error' })
  }
}

function openDuplicate() {
  if (isDirty.value) {
    toast.add({
      title: 'Save or discard changes first',
      description: 'Duplicate uses the latest persisted Layout revision.',
      color: 'warning'
    })
    return
  }
  duplicateState.name = `${workingName.value} copy`
  duplicateNameError.value = ''
  pendingDuplicate.value = null
  duplicateOpen.value = true
}

function handleDuplicateOpenChange(nextOpen: boolean) {
  if (duplicating.value && !nextOpen) return
  duplicateOpen.value = nextOpen
}

async function submitDuplicate(event: FormSubmitEvent<{ name: string }>) {
  if (!workingId.value || duplicating.value) return
  const request = { token: ++latestDuplicateToken, layoutId: workingId.value }
  duplicateNameError.value = ''
  try {
    const resource = await duplicateLayout(request.layoutId, event.data.name)
    if (request.token !== latestDuplicateToken || request.layoutId !== layoutId.value || request.layoutId !== workingId.value) return
    pendingDuplicate.value = { resource, ...request }
    duplicateOpen.value = false
  } catch (duplicateError: any) {
    if (request.token !== latestDuplicateToken || request.layoutId !== layoutId.value) return
    duplicateNameError.value = layoutValidationIssuesFromFetchError(duplicateError).find(issue => issue.path === 'name')?.message
      || duplicateError?.data?.statusMessage
      || duplicateError?.statusMessage
      || 'Choose another name and try again.'
    await nextTick()
    globalThis.document.querySelector<HTMLElement>('[data-layout-duplicate-name]')?.focus()
  }
}

function handleDuplicateAfterLeave() {
  const pendingResource = pendingDuplicate.value
  pendingDuplicate.value = null
  afterLayoutOverlayFocusRestored(async () => {
    globalThis.document.querySelector<HTMLElement>('[data-layout-duplicate-trigger]')?.focus()
    if (!pendingResource
      || pendingResource.token !== latestDuplicateToken
      || pendingResource.layoutId !== layoutId.value) return
    allowNextNavigation()
    await navigateTo(`/_desk/site/layouts/${encodeURIComponent(pendingResource.resource.id)}`)
  })
}

async function removeLayout() {
  if (!workingId.value || !workingCanDelete.value || deleting.value) return
  const accepted = await confirm({
    title: `Delete ${workingName.value}?`,
    body: 'This permanently deletes the unreferenced Layout resource.',
    confirmLabel: 'Delete Layout'
  })
  if (!accepted) return
  const submittedId = workingId.value
  try {
    await deleteLayout(submittedId, workingRevision.value)
    if (submittedId !== layoutId.value) return
    allowNextNavigation()
    await navigateTo('/_desk/site/layouts')
  } catch (deleteError: any) {
    const usage = layoutUsageFromFetchError(deleteError)
    if (usage && submittedId === workingId.value) {
      workingUsage.value = usage
      workingCanDelete.value = false
    }
    staleConflict.value = layoutStaleConflictFromFetchError(deleteError)
    toast.add({
      title: 'Could not delete Layout',
      description: usage?.length
        ? `Used by: ${usage.map(item => item.label).join(', ')}`
        : deleteError?.data?.statusMessage || deleteError?.statusMessage || 'Reload and try again.',
      color: 'error'
    })
  }
}
</script>

<template>
  <SiteAdminSection
    section="layouts"
    title="Edit Layout" workspace
  >
    <template #title>
      <div class="flex min-w-0 items-center gap-1">
        <UButton to="/_desk/site/layouts" aria-label="Back to Layouts" icon="i-lucide-arrow-left" color="neutral" variant="ghost" />
        <UInput
          v-if="currentResourceReady" v-model="workingName" aria-label="Layout name" maxlength="80" variant="none"
          :class="nameDirty ? 'w-20 sm:w-52' : 'w-36 sm:w-52'" :ui="{ base: 'font-semibold px-1' }" data-layout-name-input
          @keydown.enter.prevent="rename" @keydown.esc="workingName = baselineName"
        />
        <UButton v-if="nameDirty" size="sm" color="neutral" variant="soft" :loading="renaming" :disabled="busy" @click="rename">Rename</UButton>
      </div>
    </template>
    <template #actions>
      <template v-if="currentResourceReady">
        <span v-if="isDirty" class="mr-2 hidden text-xs text-warning sm:block">Unsaved changes</span>
        <UDropdownMenu :items="[
          { label: 'Duplicate', icon: 'i-lucide-copy', disabled: busy || isDirty, onSelect: openDuplicate },
          { label: 'Delete', icon: 'i-lucide-trash-2', disabled: !workingCanDelete || busy, onSelect: removeLayout }
        ]">
          <UButton icon="i-lucide-ellipsis" color="neutral" variant="ghost" data-layout-duplicate-trigger aria-label="Layout actions" :title="workingUsage.length ? 'Used by ' + workingUsage.map(item => item.label).join(', ') : 'Layout actions'" />
        </UDropdownMenu>
        <UButton :loading="saving" :disabled="!documentDirty || nameDirty || busy || missingMenuElements.length > 0" @click="save">Save</UButton>
      </template>
    </template>
    <div v-if="pending" class="space-y-3" aria-busy="true" aria-label="Loading Layout">
      <USkeleton class="h-24 w-full" />
      <USkeleton class="h-96 w-full" />
    </div>

    <UAlert
      v-else-if="error"
      title="This Layout is unavailable"
      :description="error.statusMessage || 'Return to the Layout list and try again.'"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
    />

    <UAlert
      v-else-if="missingResource"
      title="Layout not found"
      description="It may have been deleted in another session."
      color="warning"
      variant="subtle"
      icon="i-lucide-circle-alert"
    >
      <template #actions><UButton to="/_desk/site/layouts">Return to Layouts</UButton></template>
    </UAlert>

    <section v-else-if="repairResource" class="space-y-4" data-layout-repair-required>
      <UAlert
        title="This Layout requires repair"
        description="The stored document failed strict validation. No raw or unknown elements are exposed in the visual editor."
        color="warning"
        variant="subtle"
        icon="i-lucide-shield-alert"
      />
      <div class="border-b border-default pb-4">
        <h2 class="font-semibold text-highlighted">{{ repairResource.name }}</h2>
        <p class="mt-1 text-sm text-muted">Revision {{ repairResource.revision }} · {{ repairResource.repair.issues.length }} validation issues</p>
        <p class="mt-1 break-all text-xs text-dimmed">Stable ID: {{ repairResource.id }}</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <UButton icon="i-lucide-rotate-cw" color="neutral" variant="outline" @click="reloadLatest">Reload</UButton>
        <UButton
          icon="i-lucide-trash-2"
          color="error"
          variant="outline"
          :disabled="!workingCanDelete"
          :loading="deleting"
          @click="removeLayout"
        >
          Delete unreferenced Layout
        </UButton>
      </div>
      <UAlert
        v-if="workingUsage.length"
        title="Deletion is guarded"
        :description="`Used by: ${workingUsage.map(item => item.label).join(', ')}`"
        color="info"
        variant="subtle"
        icon="i-lucide-link"
      />
    </section>

    <section v-else-if="document && currentResourceReady" class="flex min-h-0 flex-1 flex-col" :data-layout-editor-id="workingId">
      <UAlert
        v-if="staleConflict"
        title="A newer Layout revision is available"
        :description="`Revision ${staleConflict.currentRevision}${staleConflict.updatedBy ? ` was saved by ${staleConflict.updatedBy}` : ' was saved elsewhere'}. Your local draft is preserved.`"
        color="error"
        variant="subtle"
        icon="i-lucide-git-compare-arrows"
        data-layout-stale-conflict
      >
        <template #actions>
          <UButton color="neutral" variant="outline" icon="i-lucide-rotate-cw" @click="reloadLatest">Reload latest</UButton>
        </template>
      </UAlert>

      <UAlert
        v-if="validationIssues.length"
        title="Layout validation needs attention"
        :description="validationIssues[0]?.message"
        color="warning"
        variant="subtle"
        icon="i-lucide-triangle-alert"
      />

      <UAlert
        v-if="missingMenuElements.length"
        title="A referenced Menu set is missing"
        description="Choose an available Menu set before saving this Layout."
        color="error"
        variant="subtle"
        icon="i-lucide-link-2-off"
        data-layout-menu-reference-missing
      >
        <template #actions>
          <UButton color="neutral" variant="outline" @click="selectElement(missingMenuElements[0]!.id)">Review Menu element</UButton>
        </template>
      </UAlert>

      <div ref="workspace" class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-muted/60" data-layout-editor-workspace>
        <UDashboardToolbar class="bg-default px-2 sm:px-3" data-layout-command-bar>
          <template #left>
            <UButton
              :label="mode === 'edit' ? 'Preview' : 'Edit'"
              :aria-label="mode === 'edit' ? 'Preview' : 'Edit'"
              :ui="{ label: 'hidden sm:inline' }"
              :icon="mode === 'edit' ? 'i-lucide-eye' : 'i-lucide-pencil'"
              color="neutral"
              variant="ghost"
              size="sm"
              data-layout-preview-toggle
              @click="togglePreview"
            />
            <UFieldGroup size="sm" class="max-[380px]:hidden" role="group" aria-label="Layout canvas viewport" data-layout-viewport-group>
              <UButton
                v-for="item in [
                  { label: 'Desktop', value: 'desktop', icon: 'i-lucide-monitor' },
                  { label: 'Tablet', value: 'tablet', icon: 'i-lucide-tablet' },
                  { label: 'Mobile', value: 'mobile', icon: 'i-lucide-smartphone' }
                ]"
                :key="item.value"
                :label="item.label"
                :icon="item.icon"
                :aria-label="item.label"
                color="neutral"
                :variant="viewport === item.value ? 'soft' : 'ghost'"
                :ui="{ label: 'hidden' }" :title="item.label" :aria-pressed="viewport === item.value"
                @click="setViewport(item.value)"
              />
            </UFieldGroup>
            <USelectMenu
              v-model="pageId" :items="pages" value-key="value" aria-label="Preview Page"
              variant="ghost" icon="i-lucide-file-text" placeholder="Page skeleton" size="sm" class="w-12 sm:w-48"
              :ui="{ value: 'hidden sm:block', placeholder: 'hidden sm:block', content: 'min-w-48' }"
            />
          </template>
          <template #right>
            <UButton icon="i-lucide-undo-2" color="neutral" variant="ghost" aria-label="Undo" :disabled="!history?.past.length || mode === 'preview'" @click="undo" />
            <UButton icon="i-lucide-redo-2" color="neutral" variant="ghost" aria-label="Redo" :disabled="!history?.future.length || mode === 'preview'" @click="redo" />
            <UButton v-if="mode === 'edit'" icon="i-lucide-panel-right" color="neutral" variant="ghost" aria-label="Toggle Layout editor panel" :aria-expanded="docked ? !panelCollapsed : drawerOpen" data-layout-panel-toggle @click="togglePanel" />
          </template>
        </UDashboardToolbar>

        <div class="flex min-h-0 min-w-0 flex-1 flex-nowrap">
          <main class="min-h-0 min-w-0 flex-1 overflow-auto p-1.5 sm:p-4" aria-label="Layout canvas">
            <LayoutCanvas
              :key="workingId"
              ref="canvas"
              :page-id="pageId === ':empty' ? undefined : pageId"
              :document="document"
              :viewport="viewport"
              :selected-region-id="selection.regionId"
              :selected-element-id="selection.elementId"
              :preview="mode === 'preview'"
              @select-region="selectRegion"
              @select-element="selectElement"
              @insert="insertAt"
              @ungroup="removeElement"
              @change="canvasChange"
              @undo="undo"
              @redo="redo"
              @drop="handleCanvasDrop"
            />
          </main>

          <LayoutPanelHost
            v-if="mode === 'edit'" v-model:open="drawerOpen"
            :docked="docked" :collapsed="panelCollapsed"
            :min-width="minPanelWidth" :max-width="maxPanelWidth"
            @closed="handleDrawerClosed"
          >
            <LayoutEditorPanel
              :draggable="docked"
              v-model:active-tab="activePanel"
              :document="document"
              :descriptors="descriptors"
              :selected-region-id="selection.regionId"
              :selected-element-id="selection.elementId"
              :menu-sets="menuData?.items ?? []"
              :menu-pending="menuPending"
              :viewport="viewport"
              @request-add="requestElementAdd"
              @request-intro="requestIntro"
              @choose-image="chooseImage"
              @palette-dragstart="startPaletteDrag"
              @update-document="commitDocument"
              @update-element="updateElement"
              @select-region="selectRegion"
              @move-element="moveElement"
              @duplicate-element="duplicateElement"
              @remove-element="removeElement"
            />
          </LayoutPanelHost>
        </div>
      </div>

      <p class="sr-only" role="status" aria-live="polite" aria-atomic="true">{{ announcement }}</p>
    </section>

    <UModal v-model:open="imageOpen" title="Layout image" :ui="{ content: 'max-w-md', footer: 'justify-end' }">
      <template #body>
        <div class="space-y-4">
          <CmsAssetPicker v-model="imageId" image-only compact />
          <UFormField label="Alternative text">
            <UInput v-model="imageAlt" :maxlength="500" class="w-full" />
          </UFormField>
        </div>
      </template>
      <template #footer>
        <UButton color="neutral" variant="ghost" @click="imageOpen = false">Cancel</UButton>
        <UButton :disabled="!imageId" @click="confirmImage">Use image</UButton>
      </template>
    </UModal>

    <UModal
      :open="duplicateOpen"
      title="Duplicate Layout"
      :dismissible="!duplicating"
      :close="duplicating ? false : true"
      :ui="{ footer: 'justify-end' }"
      @update:open="handleDuplicateOpenChange"
      @after:leave="handleDuplicateAfterLeave"
    >
      <template #body>
        <UForm :id="duplicateFormId" :schema="layoutDuplicateSchema" :state="duplicateState" :loading-auto="false" @submit="submitDuplicate">
          <UFormField name="name" label="Duplicate name" required :error="duplicateNameError || undefined">
            <UInput v-model="duplicateState.name" class="w-full" maxlength="80" autofocus data-layout-duplicate-name />
          </UFormField>
        </UForm>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton type="button" color="neutral" variant="outline" :disabled="duplicating" @click="handleDuplicateOpenChange(false)">Cancel</UButton>
          <UButton type="submit" :form="duplicateFormId" icon="i-lucide-copy" :loading="duplicating">Duplicate</UButton>
        </div>
      </template>
    </UModal>
  </SiteAdminSection>
</template>
