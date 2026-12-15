<script setup lang="ts">
import type { LayoutRenderProjection } from '~~/shared/layout-rendering'
import LayoutComposition from '~/components/layout-renderer/LayoutComposition.vue'
import BuiltInLayoutRenderer from '~/components/layout-renderer/BuiltInLayoutRenderer.vue'

defineProps<{ projection?: LayoutRenderProjection | null }>()
</script>

<template>
  <LayoutComposition v-if="projection" :projection="projection">
    <slot />
    <template #fallback><BuiltInLayoutRenderer><slot /></BuiltInLayoutRenderer></template>
  </LayoutComposition>
  <BuiltInLayoutRenderer v-else><slot /></BuiltInLayoutRenderer>
</template>
