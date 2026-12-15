<script setup lang="ts">
import type { ResolvedLayoutElement } from '~~/shared/layout-rendering'
import { layoutSiblings } from '~~/shared/site-layout'

const props = defineProps<{ element: ResolvedLayoutElement, elements: ResolvedLayoutElement[] }>()
function children(column: number) {
  return layoutSiblings(props.elements, props.element.region, { id: props.element.id, column })
    .filter(item => item.type !== 'page-content' && item.type !== 'grouper' && item.type !== 'columns')
}
</script>

<template>
  <div
    v-if="element.type === 'grouper'" class="layout-grouper" data-layout-element="grouper"
    :data-direction="element.props.direction" :style="{ gap: element.props.gap + 'px', alignItems: element.props.align }"
  >
    <template v-for="item in children(0)" :key="item.id"><slot :element="item" /></template>
  </div>
  <div
    v-else-if="element.type === 'columns'" class="halo-columns layout-columns" data-layout-element="columns"
    :data-ratio="element.props.ratio" :data-narrow="element.props.narrow"
  >
    <div v-for="i in element.props.count" :key="i" class="halo-column">
      <template v-for="item in children(i - 1)" :key="item.id"><slot :element="item" /></template>
    </div>
  </div>
  <slot v-else :element="element" />
</template>
