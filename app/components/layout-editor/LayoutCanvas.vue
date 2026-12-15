<script setup lang="ts">
import { EditorContent, useEditor, VueNodeViewRenderer } from '@tiptap/vue-3'
import type { ResolvedPos } from '@tiptap/pm/model'
import { NodeSelection, TextSelection } from '@tiptap/pm/state'
import type { Editor } from '@tiptap/core'
import { layoutRowTracks } from '~~/shared/site-layout-renderer'
import { layoutCanvasKey, type LayoutPreview } from '~/editor/layout/context'
import { createLayoutProfile, editorToLayout, layoutToEditor } from '~/editor/profiles/layout'
import { canGroupLayoutType, type LayoutParent, layoutElementRegistry, layoutElementTypes, type LayoutDocument, type LayoutElementType, type LayoutRegionKey, type LayoutViewport } from '~~/shared/site-layout'
import type { LayoutEditorDropPayload, LayoutEditorSelection } from '~/utils/layout-editor'
import LayoutNodeView from './LayoutNodeView.vue'

const props = defineProps<{
  document: LayoutDocument
  viewport: LayoutViewport
  selectedRegionId: LayoutRegionKey
  selectedElementId?: string
  preview: boolean
  pageId?: string
}>()
const emit = defineEmits<{
  selectRegion: [regionId: LayoutRegionKey]
  selectElement: [elementId: string]
  drop: [payload: LayoutEditorDropPayload, regionId: LayoutRegionKey, index: number, parent?: LayoutParent]
  change: [document: LayoutDocument, selection: LayoutEditorSelection]
  insert: [type: LayoutElementType, regionId: LayoutRegionKey, index: number, emptyId?: string, parent?: LayoutParent]
  ungroup: [id: string]
  undo: []
  redo: []
}>()

const toast = useToast()
const result = shallowRef<LayoutPreview>()
const failed = ref(false)
const waiting = ref(false)
const paper = ref<HTMLElement>()
const popup = ref<HTMLElement>()
const menu = shallowRef<{ id: LayoutRegionKey, x: number, y: number, index: number, emptyId?: string, parent?: LayoutParent }>()
const handle = ref<{ id: string, x: number, y: number }>()
const dragging = ref(false)
const target = ref<HTMLElement>()
const choices = computed(() => layoutElementTypes.filter(type => menu.value && (!menu.value.parent || canGroupLayoutType(type)) &&
  isLayoutElementTypeDropAllowed(props.document, type, menu.value.id, true)))
const style = computed(() => {
  const grid = props.document.grid
  return {
    maxWidth: props.viewport === 'mobile' ? '390px' : props.viewport === 'tablet' ? '768px' : ({ content: '64rem', wide: '80rem', full: 'none' })[grid.maxWidth],
    '--lc-columns': grid.columns[props.viewport],
    '--lc-rows': layoutRowTracks(grid, props.viewport),
    '--lc-gap': ({ none: '0px', compact: '8px', comfortable: '16px', spacious: '24px' })[grid.gap]
  }
})

const colorMode = useColorMode()
const previewMode = computed(() => colorMode.value === 'dark' ? 'dark' : 'light')
const retry = ref(0)
watch([() => props.document, () => props.pageId, previewMode, retry], ([, id, mode], previous, onCleanup) => {
  if (!import.meta.client) return
  if (previous?.[1] !== id || previous?.[2] !== mode) result.value = undefined
  waiting.value = true
  failed.value = false
  let current = true
  const controller = new AbortController()
  const timer = setTimeout(async () => {
    try {
      const response = await $fetch<LayoutPreview>('/api/preview/layout', {
        method: 'POST', body: { document: props.document, pageId: id || undefined, colorMode: mode }, signal: controller.signal
      })
      if (current) result.value = response
    } catch {
      if (current) {
        failed.value = true
        result.value = undefined
      }
    } finally {
      if (current) waiting.value = false
    }
  }, 280)
  onCleanup(() => {
    current = false
    controller.abort()
    clearTimeout(timer)
  })
}, { immediate: true })

function openMenu(id: LayoutRegionKey, rect: Pick<DOMRect, 'left' | 'bottom'>, index: number, emptyId?: string, parent?: LayoutParent) {
  menu.value = { id, emptyId, parent, x: Math.max(8, Math.min(innerWidth - 224, rect.left)), y: Math.max(6, Math.min(innerHeight - 368, rect.bottom + 4)), index }
  nextTick(() => popup.value?.querySelector('button')?.focus())
}
provide(layoutCanvasKey, {
  get document() { return props.document },
  get viewport() { return props.viewport },
  get result() { return result.value },
  get selectedRegionId() { return props.selectedRegionId },
  get selectedElementId() { return props.selectedElementId },
  choose: id => emit('selectElement', id),
  region: id => emit('selectRegion', id),
  addChild(parent, button) {
    const owner = selectedLayoutElement(props.document, parent.id)
    if (owner) openMenu(owner.region, button.getBoundingClientRect(), layoutElementsInRegion(props.document, owner.region, parent).length, undefined, parent)
  },
  add: (id, button) => openMenu(id, button.getBoundingClientRect(), layoutElementsInRegion(props.document, id).length)
})

function parentAt(pos: ResolvedPos, depth: number): LayoutParent | undefined {
  const node = pos.node(depth)
  if (node.type.name === 'haloGrouper') return { id: node.attrs.elementId, column: 0 }
  if (node.type.name === 'haloColumn') return { id: node.attrs.owner, column: node.attrs.column }
}

function cursor(instance: Editor) {
  const { $from } = instance.state.selection
  const regionId = $from.depth ? $from.node(1).attrs.regionId : null
  let elementId = instance.state.selection instanceof NodeSelection ? $from.nodeAfter?.attrs.elementId : undefined
  for (let depth = $from.depth; depth > 1 && !elementId; depth--) elementId = $from.node(depth).attrs.elementId
  return { regionId: regionId || props.selectedRegionId, elementId }
}
let syncing = false
const profile = createLayoutProfile({
  source: () => props.document,
  view: VueNodeViewRenderer(LayoutNodeView),
  onReject: description => toast.add({ title: 'Cannot edit this block', description, color: 'warning' })
})
const editor = useEditor({
  extensions: profile.extensions,
  content: layoutToEditor(props.document),
  editorProps: {
    attributes: { 'aria-label': 'Layout blocks', class: 'lc-grid' },
    handleKeyDown(view, event) {
      if (event.isComposing) return false
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.stopPropagation()
        if (event.shiftKey) emit('redo')
        else emit('undo')
        return true
      }
      const { $from, empty } = view.state.selection
      if (view.state.selection instanceof NodeSelection && (event.key === 'Backspace' || event.key === 'Delete')) {
        const node = view.state.selection.node
        if (node.type.name === 'haloGrouper' || node.type.name === 'haloColumns') {
          emit('ungroup', node.attrs.elementId)
          return true
        }
      }
      if (view.state.selection instanceof NodeSelection && ($from.depth === 1 || parentAt($from, $from.depth)) && (event.key === 'Enter' || event.key === '/')) {
        const region = $from.node(1).attrs.regionId
        const parent = parentAt($from, $from.depth)
        if (event.key === '/') openMenu(region, view.coordsAtPos($from.pos), $from.index() + 1, undefined, parent)
        else emit('insert', 'paragraph', region, $from.index() + (event.shiftKey ? 0 : 1), undefined, parent)
        return true
      }
      if (event.key === '/' && !event.metaKey && !event.ctrlKey && empty && $from.depth >= 2 && $from.parent.attrs.elementId && !$from.parent.textContent) {
        openMenu($from.node(1).attrs.regionId, view.coordsAtPos($from.pos), $from.index(-1), $from.parent.attrs.elementId, parentAt($from, $from.depth - 1))
        return true
      }
      return false
    },
    handlePaste(view, event) {
      const text = event.clipboardData?.getData('text/plain')
      if (text && view.state.selection.$from.parent.isTextblock) {
        view.dispatch(view.state.tr.insertText(text.replace(/[\r\n]+/g, ' ')))
      }
      return true
    },
    handleDrop: () => true
  },
  onSelectionUpdate({ editor }) {
    if (syncing || !editor.isFocused) return
    const current = cursor(editor)
    if (current.elementId && current.elementId !== props.selectedElementId) emit('selectElement', current.elementId)
  },
  onUpdate({ editor }) {
    if (!syncing) emit('change', editorToLayout(editor.getJSON(), props.document), cursor(editor))
  }
})

function focusBlock(id?: string, introIndex?: number) {
  const instance = editor.value
  if (!instance || !id) return
  instance.state.doc.descendants((node, pos) => {
    if (node.attrs.elementId !== id) return true
    if (introIndex !== undefined) {
      const entry = node.maybeChild(introIndex)
      if (!entry) return false
      pos++
      for (let i = 0; i < introIndex; i++) pos += node.child(i).nodeSize
      node = entry
    }
    const { tr, doc } = instance.state
    const selection = node.isTextblock
      ? TextSelection.create(doc, pos + 1 + node.content.size)
      : NodeSelection.create(doc, pos)
    instance.view.dispatch(tr.setSelection(selection).scrollIntoView())
    instance.view.focus()
    return false
  })
}
defineExpose({ focusBlock })
watch(() => [props.viewport, props.preview], () => {
  handle.value = undefined
  menu.value = undefined
})
watch(() => props.document, next => {
  handle.value = undefined
  const instance = editor.value
  if (!instance) return
  const updated = instance.schema.nodeFromJSON(layoutToEditor(next))
  if (updated.eq(instance.state.doc)) return
  syncing = true
  try {
    instance.commands.setContent(updated, { emitUpdate: false })
    if (instance.isFocused) focusBlock(props.selectedElementId)
  } finally {
    syncing = false
  }
})

function insert(type: LayoutElementType) {
  if (!menu.value) return
  const { id, index, emptyId, parent } = menu.value
  menu.value = undefined
  emit('insert', type, id, index, emptyId, parent)
}
function menuKeys(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    menu.value = undefined
    editor.value?.view.focus()
  }
  if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return
  event.preventDefault()
  const buttons = [...popup.value!.querySelectorAll('button')]
  const index = buttons.indexOf(event.target as HTMLButtonElement)
  buttons[(index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus()
}
function showHandle(event: MouseEvent) {
  if (event.buttons || dragging.value || !paper.value || !(event.target instanceof Element)) return
  if (event.target.closest('.lc-grip')) return
  const block = event.target.closest<HTMLElement>('.lc-flow > [data-element]')
  const id = block?.dataset.element
  const element = props.document.elements.find(item => item.id === id)
  if (!block || !element || element.type === 'page-content') {
    handle.value = undefined
    return
  }
  const rect = block.getBoundingClientRect()
  const parent = paper.value.getBoundingClientRect()
  handle.value = { x: Math.max(0, rect.left - parent.left - 17), y: rect.top - parent.top, id: element.id }
}
const dragKey = 'application/x-halopress-layout-element'
function start(event: DragEvent) {
  if (!handle.value || !event.dataTransfer) return
  dragging.value = true
  event.dataTransfer.setData(dragKey, JSON.stringify({ kind: 'element', elementId: handle.value.id }))
  event.dataTransfer.effectAllowed = 'move'
}
function clearDrop() {
  target.value?.removeAttribute('data-drop')
  target.value = undefined
  dragging.value = false
}
function drag(event: DragEvent) {
  if (!(event.target instanceof Element) || !event.dataTransfer?.types.includes(dragKey)) return
  event.preventDefault()
  event.stopPropagation()
  clearDrop()
  const region = event.target.closest<HTMLElement>('[data-region]')
  const id = props.document.grid.regions.find(r => r.id === region?.dataset.region)?.id
  if (!id || !region) return
  const lane = event.target.closest<HTMLElement>('[data-owner]')
  const parent = lane?.dataset.owner ? { id: lane.dataset.owner, column: Number(lane.dataset.column) } : undefined
  const candidate = event.target.closest<HTMLElement>('.lc-flow > [data-element]')
  const block = parent && candidate?.dataset.element === parent.id ? null : candidate
  const rect = block?.getBoundingClientRect()
  const horizontal = parent ? lane?.classList.contains('is-row') : id === 'header' || id === 'footer'
  const before = rect && (horizontal ? event.clientX < rect.left + rect.width / 2 : event.clientY < rect.top + rect.height / 2)
  if (event.type === 'dragover') {
    dragging.value = true
    target.value = block || lane || region
    target.value.dataset.drop = before ? 'before' : 'after'
    return
  }
  const siblings = layoutElementsInRegion(props.document, id, parent)
  const index = block ? siblings.findIndex(item => item.id === block.dataset.element) + (before ? 0 : 1) : siblings.length
  try {
    const data = JSON.parse(event.dataTransfer.getData(dragKey))
    if (data?.kind !== 'palette' && data?.kind !== 'element') return
    if (data.kind === 'palette' && !layoutElementTypes.includes(data.type)) return
    const type = data.kind === 'palette' ? data.type : selectedLayoutElement(props.document, data.elementId)?.type
    if (type && (!parent || canGroupLayoutType(type)) && isLayoutElementDropAllowed(props.document, data, id)) emit('drop', data, id, index, parent)
    else toast.add({ title: 'Choose a compatible region', color: 'warning' })
  } catch { /* Foreign drag data */ }
}
function closeMenu(event: Event) {
  if (!popup.value?.contains(event.target as HTMLElement)) menu.value = undefined
}
onMounted(() => {
  window.addEventListener('pointerdown', closeMenu)
  window.addEventListener('dragend', clearDrop)
})
onBeforeUnmount(() => {
  window.removeEventListener('pointerdown', closeMenu)
  window.removeEventListener('dragend', clearDrop)
})
</script>

<template>
  <div class="lc-outer" :class="{ 'is-editing': !preview }" :style="style" :data-viewport="viewport" :aria-busy="waiting">
    <div v-if="failed" role="alert" class="flex items-center justify-center gap-2 bg-muted p-2 text-sm">
      Preview unavailable
      <UButton size="xs" variant="outline" color="neutral" @click="retry++">Retry</UButton>
    </div>
    <iframe v-if="preview && result" class="size-full grow border-0" sandbox="allow-same-origin" :srcdoc="result.html" title="Layout preview" />
    <div v-else-if="preview && waiting" class="m-auto text-sm text-muted" role="status">Loading preview…</div>
    <div
      v-show="!preview" ref="paper" class="lc-paper"
      @mousemove="showHandle" @mouseleave="!dragging && (handle = undefined)" @dragover.capture="drag"
      @drop.capture="drag" @dragend="clearDrop" @dragleave.self="clearDrop"
    >
      <EditorContent v-if="editor" :editor="editor" class="lc-editor" />
      <button
        v-if="handle" class="lc-grip" type="button" aria-label="Move block" draggable="true"
        :style="{ left: handle.x + 'px', top: handle.y + 'px' }"
        @click="emit('selectElement', handle.id)" @dragstart="start"
      >
        <UIcon name="i-lucide-grip-vertical" class="size-4" />
      </button>
    </div>
    <Teleport to="body">
      <div v-if="menu" ref="popup" class="lc-menu" role="menu" aria-label="Add block" :style="{ top: menu.y + 'px', left: menu.x + 'px' }" @keydown="menuKeys">
        <UButton
          v-for="type in choices" :key="type" role="menuitem" :icon="layoutElementRegistry[type].icon"
          :label="layoutElementRegistry[type].label" color="neutral" variant="ghost" class="w-full" @click="insert(type)"
        />
      </div>
    </Teleport>
  </div>
</template>

<style src="./layout-canvas.css"></style>
