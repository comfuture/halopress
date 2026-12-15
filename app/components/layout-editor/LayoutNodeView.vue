<script setup lang="ts">
import { NodeViewContent, NodeViewWrapper, type NodeViewProps } from '@tiptap/vue-3'
import { layoutCanvasKey } from '~/editor/layout/context'
import { layoutSpacerFlex } from '~~/shared/site-layout-renderer'
import { layoutType } from '~/editor/profiles/layout'
import { layoutElementRegistry } from '~~/shared/site-layout'

const props = defineProps<NodeViewProps>()
const canvas = inject(layoutCanvasKey)!
const region = computed(() => canvas.document.grid.regions.find(item => item.id === props.node.attrs.regionId))
const placement = computed(() => region.value?.placement[canvas.viewport])
const id = computed(() => props.node.attrs.elementId)
const type = computed(() => layoutType(props.node.type.name))
const settings = computed(() => props.node.attrs.settings)
const resolved = computed(() => canvas.result?.projection.elements.find(item => item.id === id.value))
const label = computed(() => type.value ? layoutElementRegistry[type.value].label : '')
const horizontal = computed(() => region.value?.id === 'header' || region.value?.id === 'footer')

function select() {
  const pos = props.getPos()
  if (pos === undefined || !id.value) return
  props.editor.commands.setNodeSelection(pos)
  canvas.choose(id.value)
}
</script>

<template>
  <NodeViewWrapper
    v-if="region && placement" as="section"
    class="lc-region" :class="{ 'is-current': canvas.selectedRegionId === region.id, 'is-hidden': placement.visibility === 'hidden' }"
    :data-region="region.id" :aria-label="region.id.replaceAll('-', ' ')"
    :style="{
      gridColumn: placement.column + ' / span ' + placement.span,
      gridRow: placement.row,
      display: placement.visibility === 'hidden' ? 'none' : undefined
    }"
  >
    <div class="lc-region-tools" contenteditable="false">
      <button type="button" class="capitalize" @click="canvas.region(region.id)">{{ region.id.replaceAll('-', ' ') }}</button>
      <button type="button" :aria-label="'Add block to ' + region.id" @click="canvas.add(region.id, $event.currentTarget as HTMLElement)">
        <UIcon name="i-lucide-plus" class="size-3.5" />
      </button>
    </div>
    <NodeViewContent class="lc-flow" :class="{ 'is-row': horizontal }" :style="{ justifyContent: region.flow }" />
  </NodeViewWrapper>

  <NodeViewWrapper
    v-else-if="node.type.name === 'haloColumn'" class="halo-column lc-column"
    :data-owner="node.attrs.owner" :data-column="node.attrs.column"
  >
    <button
      type="button" contenteditable="false" class="lc-add-child" :aria-label="'Add block to column ' + (node.attrs.column + 1)"
      @click="canvas.addChild({ id: node.attrs.owner, column: node.attrs.column }, $event.currentTarget as HTMLElement)"
    ><UIcon name="i-lucide-plus" class="size-3.5" /></button>
    <NodeViewContent class="lc-flow" />
  </NodeViewWrapper>

  <NodeViewWrapper
    v-else-if="type === 'grouper' || type === 'columns'" class="lc-block lc-container"
    :data-element="id" :data-kind="type" :class="{ 'is-current': id === canvas.selectedElementId }"
  >
    <div class="lc-region-tools" contenteditable="false">
      <button type="button" :data-layout-element-select="id" @click="select">
        <UIcon :name="layoutElementRegistry[type].icon" class="mr-1 size-3.5" />{{ label }}
      </button>
      <button
        v-if="type === 'grouper'" type="button" aria-label="Add block to group"
        @click="canvas.addChild({ id, column: 0 }, $event.currentTarget as HTMLElement)"
      ><UIcon name="i-lucide-plus" class="size-3.5" /></button>
    </div>
    <NodeViewContent
      v-if="type === 'columns'" class="halo-columns lc-columns"
      :data-ratio="settings.ratio" :data-narrow="settings.narrow"
    />
    <NodeViewContent
      v-else class="lc-flow" :class="{ 'is-row': settings.direction === 'row' }"
      :data-owner="id" data-column="0" :style="{ gap: settings.gap + 'px', alignItems: settings.align }"
    />
  </NodeViewWrapper>

  <NodeViewWrapper
    v-else class="lc-block" :data-spacer="type === 'spacer' ? settings.size : undefined"
    :style="type === 'spacer' ? { flex: layoutSpacerFlex(settings.size) } : undefined" :data-element="id" :data-kind="type"
    :class="{ 'is-current': !!id && id === canvas.selectedElementId }"
  >
    <NodeViewContent v-if="type === 'page-list' || type === 'table-of-contents'" class="lc-intro" />
    <div
      class="lc-surface" :data-layout-element-select="id" contenteditable="false"
      :role="id ? 'button' : undefined" :aria-label="label" :tabindex="id ? 0 : undefined"
      @click="select" @keydown.enter.prevent="select" @keydown.space.prevent="select"
    >
      <div inert class="pointer-events-none min-w-0 select-none">
        <template v-if="type === 'page-content'">
          <iframe
            v-if="canvas.result?.bodyDocumentHtml" :srcdoc="canvas.result.bodyDocumentHtml"
            sandbox="allow-same-origin" title="Page content" class="absolute inset-0 size-full border-0"
          />
          <div v-else class="lc-page-skeleton">
            <div class="flex items-center gap-1.5 text-xs font-medium text-muted">
              <UIcon name="i-lucide-file-text" class="size-4" />Page content
            </div>
            <div class="h-6 w-3/5" />
            <div class="h-2.5 w-full" /><div class="h-2.5 w-5/6" />
            <div class="my-3 min-h-24 w-full grow" />
            <div class="h-2.5 w-full" /><div class="h-2.5 w-4/5" />
          </div>
        </template>
        <img v-else-if="type === 'image'" :src="'/assets/' + settings.assetId + '/raw'" :alt="settings.alt" class="max-h-60 max-w-full object-contain">
        <span v-else-if="type === 'spacer'" class="lc-space" />
        <hr v-else-if="type === 'divider'" class="border-default">
        <div v-else-if="type === 'search'" class="flex items-center gap-2 rounded-md border border-default px-3 py-2 text-sm text-muted">
          <UIcon name="i-lucide-search" class="size-4" /> Search
        </div>
        <img
          v-else-if="resolved?.type === 'site-logo' && resolved.props.logoUrl"
          :src="resolved.props.logoUrl" :alt="resolved.props.siteName" class="max-w-full object-contain"
          :style="{ height: { small: '1.75rem', medium: '2.5rem', large: '3.5rem' }[resolved.props.size] }"
        >
        <span v-else-if="resolved?.type === 'site-title'" class="text-xl" :class="{ 'font-bold': settings.emphasis === 'strong' }">{{ resolved.props.siteName }}</span>
        <small v-else-if="resolved?.type === 'copyright'">{{ resolved.props.text }}</small>
        <div
          v-else-if="resolved?.type === 'menu' && resolved.props.menu.document.items.length"
          class="flex flex-wrap gap-x-4 gap-y-2 font-medium" :class="{ 'flex-col': settings.orientation === 'vertical' }"
        >
          <span v-for="item in resolved.props.menu.document.items" :key="item.id">{{ item.label }}</span>
        </div>
        <div v-else-if="resolved?.type === 'page-list' && resolved.props.items.length" class="space-y-2">
          <div v-for="page in resolved.props.items" :key="page.id">{{ page.title }}</div>
        </div>
        <div v-else-if="resolved?.type === 'table-of-contents' && resolved.props.items.length" class="space-y-2">
          <div v-for="(item, i) in resolved.props.items" :key="item.id" :style="{ paddingInlineStart: (item.level - 1) * 8 + 'px' }">
            {{ settings.marker === 'ordered' ? (i + 1) + '. ' : '' }}{{ item.text }}
          </div>
        </div>
        <div v-else-if="type" class="flex items-center gap-2 text-sm text-muted">
          <UIcon :name="layoutElementRegistry[type].icon" class="size-4 shrink-0" />{{ label }}
        </div>
      </div>
    </div>
  </NodeViewWrapper>
</template>
