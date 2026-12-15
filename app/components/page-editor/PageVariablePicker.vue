<script setup lang="ts">
import { pageVariableContext } from '~/editor/page/variables'
import { routeVariableName } from '~~/shared/public-routing'

const props = defineProps<{ label: string, suggestion?: string }>()
const emit = defineEmits<{ select: [key: string] }>()
const context = inject(pageVariableContext, null)
const open = ref(false)
const query = ref('')
const fallback = ref('')
const invalidFallback = computed(() => /[{}]/.test(fallback.value))
const paths = computed(() => context?.names.value ?? [])
const queries = computed(() => {
  const keys = [...(context?.variables.value.keys() ?? [])].filter(key => key.startsWith('query.')).map(key => key.slice(6))
  return props.suggestion ? [...new Set([props.suggestion, ...keys])] : keys
})
const queryKey = computed(() => query.value.replace(/^\{\{\s*([\w-]+)\s*\}\}$/, '$1'))
function choose(key: string, fromQuery = false) {
  if (!routeVariableName.test(key) || invalidFallback.value) return
  const name = fromQuery && paths.value.includes(key) ? 'query.' + key : key
  emit('select', fallback.value.trim() ? name + ' | ' + fallback.value.trim() : name)
  fallback.value = ''
  open.value = false
  query.value = ''
}
</script>

<template>
  <UPopover v-model:open="open">
    <UButton
      v-if="suggestion" class="w-full justify-between font-mono" variant="subtle"
      :label="label" :title="label" trailing-icon="i-lucide-chevron-down"
    />
    <UButton
      v-else :aria-label="label" :title="label" icon="i-lucide-braces"
      variant="ghost" color="neutral" size="sm"
    />
    <template #content>
      <div class="w-60 space-y-2 p-3">
        <UFormField v-if="!suggestion" label="Default text" :error="invalidFallback && 'Remove braces from the default text.'">
          <UInput v-model="fallback" placeholder="Optional" class="w-full" :maxlength="256" />
        </UFormField>
        <div v-if="paths.length">
          <p class="mb-1 text-xs font-medium text-muted">Path</p>
          <UButton
            v-for="key in paths" :key="key" class="w-full justify-start font-mono" size="sm"
            color="neutral" variant="ghost" :label="key" @click="choose(key)"
          />
        </div>
        <div>
          <p class="mb-1 text-xs font-medium text-muted">Query</p>
          <UButton
            v-for="key in queries" :key="key" class="w-full justify-start font-mono" size="sm"
            color="neutral" variant="ghost" :label="key" @click="choose(key, true)"
          />
          <UFieldGroup class="w-full">
            <UInput
              v-model.trim="query" placeholder="Parameter name" aria-label="Query parameter" class="min-w-0 flex-1"
              :maxlength="64" @keydown.enter.prevent="choose(queryKey, true)"
            />
            <UButton icon="i-lucide-corner-down-left" aria-label="Insert query variable" :disabled="!routeVariableName.test(queryKey)" @click="choose(queryKey, true)" />
          </UFieldGroup>
        </div>
      </div>
    </template>
  </UPopover>
</template>
