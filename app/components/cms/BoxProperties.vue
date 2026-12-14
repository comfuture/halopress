<script setup lang="ts">
import { boxAppearance, boxDefaults, boxLimits, type BoxAppearance, type BoxKind } from '~~/shared/box'

const props = defineProps<{ kind: BoxKind, appearance: BoxAppearance, hasImage?: boolean }>()
const emit = defineEmits<{ change: [appearance: BoxAppearance] }>()
const ratios = [
  { label: '1:1', value: 'square' },
  { label: '16:9', value: 'landscape' },
  { label: 'Original', value: 'original' }
] as const
const dimensions = [
  { key: 'radius', label: 'Corners' },
  { key: 'padding', label: 'Padding' },
  { key: 'borderWidth', label: 'Border' }
] as const
const colors = [
  { key: 'background', label: 'Background', fallback: '#ffffff' },
  { key: 'borderColor', label: 'Border color', fallback: '#d4d4d8' }
] as const

function update(change: Partial<BoxAppearance>) {
  emit('change', boxAppearance(props.kind, { ...props.appearance, ...change }))
}
</script>

<template>
  <div class="space-y-3">
    <div class="flex items-center justify-between">
      <h3 class="text-sm font-medium capitalize">{{ kind }}</h3>
      <UButton label="Reset" icon="i-lucide-rotate-ccw" size="xs" color="neutral" variant="ghost" @click="emit('change', boxDefaults[kind])" />
    </div>
    <UFormField v-if="kind === 'card' && hasImage" label="Image ratio">
      <UFieldGroup class="w-full">
        <UButton
          v-for="ratio in ratios" :key="ratio.value" :label="ratio.label" class="flex-1 justify-center"
          size="sm" color="neutral" variant="outline" active-variant="solid"
          :active="(appearance.imageRatio ?? 'square') === ratio.value"
          @click="update({ imageRatio: ratio.value })"
        />
      </UFieldGroup>
    </UFormField>
    <div v-for="{ key, label } in dimensions" :key="key" class="flex items-center justify-between gap-2 text-sm">
      <span>{{ label }} <span class="text-xs text-dimmed">px</span></span>
      <UInputNumber
        :aria-label="label" :min="0" :max="boxLimits[key]" :model-value="appearance[key]"
        size="sm" class="w-32"
        @update:model-value="update({ [key]: $event })"
      />
    </div>
    <template v-for="{ key, label, fallback } in colors" :key="key">
      <div v-if="key !== 'borderColor' || appearance.borderWidth" class="flex items-center justify-between gap-2 text-sm">
        <span>{{ label }}</span>
        <UPopover>
          <UButton
            color="neutral" variant="outline" class="w-32" size="sm" :aria-label="label"
            :label="appearance[key] === 'auto' ? 'Auto' : appearance[key] === 'transparent' ? 'None' : appearance[key]"
          >
            <template #leading>
              <span class="size-4 rounded-sm border border-default" :style="{ backgroundColor: appearance[key] === 'auto' ? fallback : appearance[key] }" />
            </template>
          </UButton>
          <template #content>
            <div class="space-y-2 p-3">
              <UColorPicker
                format="hex" :model-value="appearance[key].startsWith('#') ? appearance[key] : fallback"
                @update:model-value="update({ [key]: $event })"
              />
              <UInput
                :aria-label="label + ' hex'" placeholder="#ffffff" class="w-full" :maxlength="7"
                :model-value="appearance[key].startsWith('#') ? appearance[key] : ''"
                @update:model-value="value => { if (/^#[\da-f]{6}$/i.test(String(value))) update({ [key]: value }) }"
              />
              <div class="flex gap-1">
                <UButton label="Auto" size="xs" color="neutral" variant="soft" @click="update({ [key]: 'auto' })" />
                <UButton v-if="key === 'background'" label="Transparent" size="xs" color="neutral" variant="soft" @click="update({ background: 'transparent' })" />
              </div>
            </div>
          </template>
        </UPopover>
      </div>
    </template>
    <USwitch label="Shadow" :model-value="appearance.shadow" @update:model-value="update({ shadow: $event })" />
  </div>
</template>
