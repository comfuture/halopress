<script setup lang="ts">
import {
  isFilterableFieldKind
} from '~~/shared/search-field-capabilities'
import {
  setFieldFilterable,
  type SchemaSearchField
} from '~/utils/schema-search-configuration'

const props = defineProps<{
  modelValue: SchemaSearchField[]
}>()

const emit = defineEmits<{
  (event: 'update:modelValue', value: SchemaSearchField[]): void
}>()

const filterableFields = computed(() => props.modelValue
  .filter(field => !field.system && isFilterableFieldKind(field.kind)))

function updateFilterable(fieldId: string, enabled: boolean) {
  emit('update:modelValue', setFieldFilterable(props.modelValue, fieldId, enabled))
}

</script>

<template>
  <section class="min-w-0 space-y-5" aria-labelledby="schema-search-configuration-heading">
    <div>
      <h2 id="schema-search-configuration-heading" class="text-sm font-semibold text-highlighted">
        Filter configuration
      </h2>
    </div>

    <div class="space-y-2">
      <div class="divide-y divide-default">
        <div
          v-for="field in filterableFields"
          :key="field.id"
          class="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div class="min-w-0">
            <div class="truncate text-sm font-medium text-highlighted">{{ field.title || field.key }}</div>
            <div v-if="field.title && field.title !== field.key" class="font-mono text-xs text-muted">{{ field.key }}</div>
          </div>
          <USwitch
            :id="`schema-filterable-${field.id}`"
            :model-value="field.search?.filterable === true"
            :aria-label="`Filterable for ${field.title || field.key} (${field.key})`"
            @update:model-value="value => updateFilterable(field.id, value)"
          />
        </div>
      </div>
    </div>
  </section>
</template>
