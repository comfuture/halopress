<script setup lang="ts">
import { automaticInk, boxColors, isBoxColor } from '~~/shared/box'

const props = defineProps<{ label: string, background: string, property: 'background' | 'foreground' | 'borderColor' }>()
const value = defineModel<string>({ required: true })
const open = ref(false)
const listId = useId()
const hex = ref('')
const presets = ref<{ key: string, label: string, hex: string }[]>([])
const current = computed(() => {
  if (isBoxColor(value.value)) return boxColors[value.value]
  if (value.value === 'auto') return 'Auto'
  return value.value === 'transparent' ? 'None' : value.value
})
const swatch = computed(() => {
  if (value.value !== 'auto' && value.value !== 'transparent') return value.value
  if (props.property === 'foreground') return automaticInk(props.background) ?? 'text'
  return props.property === 'borderColor' ? 'border' : 'background'
})
const validHex = computed(() => /^#[a-f\d]{6}$/i.test(hex.value))

watch(open, (visible) => {
  if (!visible) return
  const style = getComputedStyle(document.body)
  const resolve = (key: string) => style.getPropertyValue(`--halo-${key}`).trim()
  presets.value = Object.entries(boxColors).map(([key, label]) => ({ key, label, hex: resolve(key) }))
  hex.value = swatch.value.startsWith('#') ? swatch.value : resolve(swatch.value)
})

function choose(color: string) {
  value.value = color
  open.value = false
}
</script>

<template>
  <div class="flex items-center justify-between gap-2 text-sm">
    <span>{{ label }}</span>
    <UPopover v-model:open="open" :content="{ align: 'end' }">
      <UButton color="neutral" variant="outline" class="w-32" size="sm" :aria-label="label" trailing-icon="i-lucide-chevron-down">
        <UIcon v-if="value === 'transparent'" name="i-lucide-circle-slash" class="size-4 text-muted" />
        <span
          v-else class="size-4 shrink-0 rounded-full ring ring-inset ring-default"
          :style="{ backgroundColor: swatch.startsWith('#') ? swatch : `var(--halo-${swatch})` }"
        />
        <span class="flex-1 truncate text-left">{{ current }}</span>
      </UButton>
      <template #content>
        <div class="w-56 space-y-2 p-2">
          <div class="grid grid-cols-5 gap-1" role="group" aria-label="Theme colors">
            <UButton
              v-for="preset in presets" :key="preset.key" :title="preset.label" :aria-label="preset.label"
              color="neutral" variant="ghost" class="size-9 justify-center p-1"
              :aria-pressed="value === preset.key" @click="choose(preset.key)"
            >
              <span
                class="size-6 rounded-full ring ring-inset ring-black/15 dark:ring-white/20"
                :class="{ 'outline-2 outline-offset-2 outline-inverted': value === preset.key }"
                :style="{ backgroundColor: `var(--halo-${preset.key})` }"
              />
            </UButton>
          </div>
          <div class="flex items-center gap-2 border-t border-muted pt-2">
            <input
              type="color" class="size-8 shrink-0 cursor-pointer" :list="listId" :aria-label="`Custom ${label}`"
              :value="validHex ? hex : '#000000'" @change="choose(($event.target as HTMLInputElement).value)"
            >
            <datalist :id="listId">
              <option v-for="preset in presets" :key="preset.key" :value="preset.hex" :label="preset.label" />
            </datalist>
            <UInput
              v-model="hex" :aria-label="`${label} hex`" placeholder="#ffffff" :maxlength="7" size="sm"
              @keydown.enter.prevent="validHex && choose(hex)"
            />
            <UButton
              icon="i-lucide-check" aria-label="Apply hex color" size="sm" color="neutral" variant="soft"
              :disabled="!validHex" @click="choose(hex)"
            />
          </div>
          <div class="flex gap-1">
            <UButton block label="Auto" size="sm" variant="soft" color="neutral" @click="choose('auto')" />
            <UButton v-if="property === 'background'" block label="Transparent" size="sm" variant="soft" color="neutral" @click="choose('transparent')" />
          </div>
        </div>
      </template>
    </UPopover>
  </div>
</template>
