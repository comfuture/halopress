<script setup lang="ts">
import type { TemplatePlan, TemplateSelection, TemplateStatus } from '~~/shared/site-template'

const props = defineProps<{ status?: TemplateStatus | null }>()
const emit = defineEmits<{ changed: [status: TemplateStatus] }>()
const open = ref(false)
const selected = ref('')
const schema = ref('')
const paths = ref<Record<string, string>>({})
const sampleDrafts = ref(false)
const narrow = ref(false)
const empty = ref(false)
const plan = shallowRef<TemplatePlan>()
const errorMessage = ref('')
const busy = ref(false)
const { confirm } = useConfirmDialog()
const toast = useToast()
const { data: catalog, error, execute } = useFetch('/api/site/templates/catalog', { immediate: false, server: false })
const current = computed(() => catalog.value?.find(item => item.id === selected.value))
const selection = computed<TemplateSelection>(() => ({
  id: selected.value, schemaKey: schema.value.trim() || undefined,
  includeSamples: sampleDrafts.value, pagePaths: paths.value
}))
watch(selection, () => {
  plan.value = undefined
  errorMessage.value = ''
}, { deep: true, flush: 'sync' })
function select(id: string) {
  selected.value = id
  schema.value = ''
  paths.value = {}
  sampleDrafts.value = false
  plan.value = undefined
}
async function show() {
  open.value = true
  if (!catalog.value) await execute()
  select(props.status?.active?.id || catalog.value?.[0]?.id || '')
}
async function apply(action: 'plan' | 'activate' | 'rollback') {
  if (busy.value) return
  if (action === 'rollback' && !await confirm({
    title: 'Restore the previous site?',
    body: 'The previous homepage, layout and theme will return. Installed pages stay published.',
    confirmLabel: 'Restore site', cancelLabel: 'Cancel'
  })) return
  errorMessage.value = ''
  busy.value = true
  try {
    if (action === 'plan') {
      plan.value = await $fetch('/api/site/templates/plan', { method: 'POST', body: selection.value })
      return
    }
    const result = action === 'rollback'
      ? await $fetch<TemplateStatus>('/api/site/templates/rollback', { method: 'POST', body: { token: props.status?.active?.token } })
      : await $fetch<TemplateStatus>('/api/site/templates/activate', { method: 'POST', body: { ...selection.value, token: plan.value?.token } })
    emit('changed', result)
    open.value = false
    toast.add({ title: action === 'rollback' ? 'Previous site restored' : 'Template activated', color: 'success' })
  } catch (cause: any) {
    plan.value = undefined
    errorMessage.value = cause.data?.statusMessage || cause.data?.message || 'Could not complete this change. Check the site and try again.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UButton label="Templates" icon="i-lucide-panels-top-left" color="neutral" variant="outline" size="sm" @click="show" />
  <UModal v-model:open="open" title="Site templates" description="Preview a website and review the changes before activation." fullscreen :dismissible="!busy" :close="!busy" :ui="{ body: 'p-0 sm:p-0 flex flex-col lg:flex-row', description: 'sr-only' }">
    <template #body>
      <div v-if="error" role="alert" class="p-5">Templates unavailable. <UButton label="Retry" variant="link" @click="show" /></div>
      <div v-else-if="!current" role="status" class="p-5">Loading templates…</div>
      <template v-else>
        <div class="flex flex-col gap-4 p-4 lg:w-80 lg:shrink-0 lg:overflow-y-auto">
          <UFormField label="Template">
            <USelect :model-value="selected" :items="catalog || []" label-key="name" value-key="id" class="w-full" :disabled="busy" @update:model-value="select" />
          </UFormField>
          <p class="text-sm">{{ current.description }}</p>
          <div class="flex items-center justify-between text-xs text-muted">
            <span>{{ current.publisher }} · {{ current.version }}</span>
            <UBadge v-if="status?.active?.id === selected" color="success" variant="subtle">Active</UBadge>
          </div>
          <details class="border-y border-default py-3 text-sm" :open="!!plan?.conflicts.length">
            <summary class="cursor-pointer font-medium">Schema and page paths</summary>
            <div class="mt-3 space-y-3">
              <UFormField label="Schema key">
                <UInput v-model="schema" :placeholder="plan?.schemaKey || current.schemaKey" :disabled="busy" class="w-full" />
              </UFormField>
              <UFormField v-for="page in current.pages" :key="page.key" :label="page.title">
                <UInput v-model="paths[page.key]" :placeholder="page.path" :disabled="busy" class="w-full" />
              </UFormField>
            </div>
          </details>
          <UCheckbox v-model="sampleDrafts" label="Add example posts as private drafts" :disabled="busy" />
          <ul v-if="plan" class="space-y-2 text-sm" aria-live="polite">
            <li v-for="change in plan.changes" :key="change">{{ change }}</li>
            <li v-for="page in plan.pages" :key="page.key" class="flex flex-wrap justify-between gap-2">
              <span>{{ page.title }}</span>
              <code class="break-all text-muted">{{ page.path }}</code>
            </li>
            <li v-for="conflict in plan.conflicts" :key="conflict" class="text-error">{{ conflict }}</li>
          </ul>
          <p v-if="errorMessage" role="alert" class="text-sm text-error">{{ errorMessage }}</p>
          <UButton v-if="plan && !plan.conflicts.length" block label="Activate template" :loading="busy" @click="apply('activate')" />
          <UButton v-else block label="Review changes" :loading="busy" @click="apply('plan')" />
          <UButton v-if="status?.canRollback" label="Restore previous site" icon="i-lucide-undo-2" color="neutral" variant="ghost" :disabled="busy" @click="apply('rollback')" />
        </div>
        <div class="flex min-w-0 flex-1 flex-col border-default bg-muted lg:border-l">
          <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
            <UCheckbox v-model="empty" label="Preview without posts" />
            <UButton :icon="narrow ? 'i-lucide-monitor' : 'i-lucide-smartphone'" :label="narrow ? 'Full width' : 'Mobile'" color="neutral" variant="ghost" size="sm" @click="narrow = !narrow" />
          </div>
          <iframe :src="'/api/site/templates/preview?id=' + encodeURIComponent(selected) + '&empty=' + Number(empty)" title="Template preview" sandbox="allow-same-origin" class="mx-auto w-full flex-1 border-t border-default bg-white min-h-112 lg:min-h-0" :class="{ 'max-w-[390px]': narrow }" />
        </div>
      </template>
    </template>
  </UModal>
</template>
