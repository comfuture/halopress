<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui'

import type {
  LayoutDocument,
  LayoutParent,
  LayoutViewport,
  LayoutIntro,
  LayoutElement,
  LayoutElementDescriptor,
  LayoutElementType,
  LayoutRegionKey
} from '~~/shared/site-layout'
import type { SiteMenuAdminResource } from '~~/shared/site-menu'
import LayoutInspector from '~/components/layout-editor/LayoutInspector.vue'

const props = defineProps<{
  draggable: boolean
  document: LayoutDocument
  viewport: LayoutViewport
  descriptors: LayoutElementDescriptor[]
  selectedRegionId: LayoutRegionKey
  selectedElementId?: string
  menuSets: SiteMenuAdminResource[]
  menuPending: boolean
}>()
const emit = defineEmits<{
  chooseImage: [id: string]
  requestIntro: [parentId: string, type: LayoutIntro['type']]
  requestAdd: [type: LayoutElementType]
  paletteDragstart: [event: DragEvent, type: LayoutElementType]
  updateDocument: [document: LayoutDocument]
  updateElement: [elementId: string, props: any]
  selectRegion: [regionId: LayoutRegionKey]
  moveElement: [elementId: string, regionId: LayoutRegionKey, index: number, direction?: 'up' | 'down', parent?: LayoutParent]
  duplicateElement: [elementId: string]
  removeElement: [elementId: string]
}>()

const activeTab = defineModel<'elements' | 'inspector'>('activeTab', { default: 'elements' })
const tabs: TabsItem[] = [
  { label: 'Blocks', value: 'elements', slot: 'elements' },
  { label: 'Properties', value: 'inspector', slot: 'inspector' }
]

function alreadyRequired(descriptor: LayoutElementDescriptor) {
  return descriptor.required && props.document.elements.some(element => element.type === descriptor.type)
}

function unavailable(descriptor: LayoutElementDescriptor) {
  return alreadyRequired(descriptor) || allowedLayoutRegions(props.document, descriptor.type).length === 0
}

function forwardElementUpdate(elementId: string, elementProps: LayoutElement['props']) {
  emit('updateElement', elementId, elementProps)
}

function forwardElementMove(
  elementId: string,
  regionId: LayoutRegionKey,
  index: number,
  direction?: 'up' | 'down',
  parent?: LayoutParent
) {
  emit('moveElement', elementId, regionId, index, direction, parent)
}
</script>

<template>
  <UTabs
    v-model="activeTab"
    :items="tabs"
    class="flex h-full min-h-0 flex-1 flex-col"
    :ui="{
      root: 'gap-0',
      list: 'min-h-12 shrink-0 rounded-none border-b border-muted',
      trigger: 'min-h-10',
      content: 'min-h-0 flex-1 overflow-hidden rounded-none p-0'
    }"
    data-layout-editor-panel
  >
    <template #elements>
      <div class="h-full min-h-0 overflow-y-auto p-4" data-layout-elements-panel>
        <div v-for="group in ['Content', 'Site']" :key="group" class="mb-5">
          <h3 class="mb-1 px-2 text-xs font-medium text-muted">{{ group }}</h3>
          <div class="grid grid-cols-2 gap-0.5">
            <UButton
              v-for="item in descriptors.filter(entry => !alreadyRequired(entry) && (['heading', 'paragraph', 'image', 'divider', 'spacer', 'grouper', 'columns'].includes(entry.type) === (group === 'Content')))"
              :key="item.type" color="neutral" variant="ghost" size="sm" :icon="item.icon"
              :label="item.label" :aria-label="'Add ' + item.label" :disabled="unavailable(item)"
              :class="['py-2', draggable && 'cursor-grab active:cursor-grabbing', item.label.length > 11 && 'col-span-2']"
              :title="unavailable(item) ? 'No compatible region' : item.summary"
              :data-layout-palette="item.type" :draggable="draggable && !unavailable(item)"
              @dragstart="emit('paletteDragstart', $event, item.type)" @click="emit('requestAdd', item.type)"
            />
          </div>
        </div>
        <div class="border-t border-muted pt-3">
          <UButton
            v-for="region in document.grid.regions" :key="region.id" block color="neutral" size="sm"
            :variant="region.id === selectedRegionId ? 'soft' : 'ghost'"
            :icon="region.placement[viewport].visibility === 'hidden' ? 'i-lucide-eye-off' : 'i-lucide-panels-top-left'"
            class="justify-start capitalize" :label="region.id.replaceAll('-', ' ')" @click="emit('selectRegion', region.id)"
          />
        </div>
      </div>
    </template>

    <template #inspector>
      <LayoutInspector
        :document="document"
        :viewport="viewport"
        @choose-image="emit('chooseImage', $event)"
        @request-intro="(id, type) => emit('requestIntro', id, type)"
        :selected-region-id="selectedRegionId"
        :selected-element-id="selectedElementId"
        :menu-sets="menuSets"
        :menu-pending="menuPending"
        @update-document="emit('updateDocument', $event)"
        @update-element="forwardElementUpdate"
        @select-region="emit('selectRegion', $event)"
        @move-element="forwardElementMove"
        @duplicate-element="emit('duplicateElement', $event)"
        @remove-element="emit('removeElement', $event)"
      />
    </template>
  </UTabs>
</template>
