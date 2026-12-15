<script setup lang="ts">
import { isSafePageUrl } from '~~/shared/page-blocks'

const props = defineProps<{ href?: string }>()
const emit = defineEmits<{ change: [value: string] }>()
const draft = ref(props.href ?? '')
const valid = computed(() => !draft.value || isSafePageUrl(draft.value))
watch(() => props.href, href => {
  draft.value = href ?? ''
})
watch(draft, value => {
  if (valid.value && value !== (props.href ?? '')) emit('change', value)
})
</script>

<template>
  <UFormField label="Link" :error="!valid && 'Use a site path or a valid URL.'">
    <UInput v-model="draft" class="w-full" :maxlength="2048" placeholder="Optional" @blur="!valid && (draft = href ?? '')" />
  </UFormField>
</template>
