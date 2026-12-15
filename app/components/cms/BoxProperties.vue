<script setup lang="ts">
import { isSafePageUrl } from '~~/shared/page-blocks'
import { boxAppearance, boxDefaults, boxLimits, type BoxAppearance, type BoxKind } from '~~/shared/box'

const props = defineProps<{ kind: BoxKind, appearance: BoxAppearance, hasImage?: boolean, href?: string | null }>()
const emit = defineEmits<{ change: [appearance: BoxAppearance], link: [href: string | null] }>()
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
  { key: 'background', label: 'Background' },
  { key: 'foreground', label: 'Foreground' },
  { key: 'borderColor', label: 'Border color' }
] as const

const link = ref('')
watch(() => props.href, value => (link.value = value ?? ''), { immediate: true })
const invalidLink = computed(() => !isSafePageUrl(link.value.trim()))

function updateLink(value: string) {
  link.value = value
  if (!invalidLink.value) emit('link', value.trim() || null)
}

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
    <UFormField v-if="kind === 'card'" label="Card link" :error="invalidLink && 'Enter a valid URL or a path starting with /.'">
      <UInput
        :model-value="link" icon="i-lucide-link" placeholder="/path or https://…" :maxlength="2048"
        size="sm" class="w-full" @update:model-value="updateLink" @keydown.enter.prevent
      >
        <template v-if="link" #trailing>
          <UButton icon="i-lucide-x" aria-label="Clear card link" variant="ghost" color="neutral" size="xs" @click="updateLink('')" />
        </template>
      </UInput>
    </UFormField>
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
    <template v-for="{ key, label } in colors" :key="key">
      <CmsBoxColorPicker
        v-if="key !== 'borderColor' || appearance.borderWidth"
        :label="label" :property="key" :background="appearance.background" :model-value="appearance[key]"
        @update:model-value="update({ [key]: $event })"
      />
    </template>
    <USwitch label="Shadow" :model-value="appearance.shadow" @update:model-value="update({ shadow: $event })" />
  </div>
</template>
