<script setup lang="ts">
const props = withDefaults(defineProps<{
  label: string
  min: number
  max: number
  step?: number
  unit?: 'px' | 'rem'
}>(), { step: 1 })
const model = defineModel<number>({ required: true })
const factor = computed(() => props.unit === 'px' ? 16 : 1)
const value = computed({
  get: () => model.value * factor.value,
  set: (v: number | null) => {
    if (v != null) model.value = v / factor.value
  }
})
</script>

<template>
  <UFormField :label="label" :hint="unit">
    <UInputNumber v-model="value" :min="min" :max="max" :step="step" class="w-full" />
  </UFormField>
</template>
