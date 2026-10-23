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

function searchMode(field: SchemaSearchField) {
  return field.search?.mode ?? 'off'
}
</script>

<template>
  <section class="min-w-0 space-y-5" aria-labelledby="schema-search-configuration-heading">
    <div>
      <h2 id="schema-search-configuration-heading" class="text-sm font-semibold text-highlighted">
        Filter configuration
      </h2>
      <p class="mt-1 text-sm text-muted">
        Configure typed filters across the Schema. These values stay in the Schema draft until you publish it.
      </p>
    </div>

    <div class="space-y-2">
      <div>
        <h3 class="text-sm font-medium text-highlighted">Filterable fields</h3>
        <p class="text-xs text-muted">
          Enabling a field that is currently off selects the same compatible search mode used by the field editor.
        </p>
      </div>

      <div class="divide-y divide-default rounded-lg border border-default">
        <div
          v-for="field in filterableFields"
          :key="field.id"
          class="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div class="min-w-0">
            <div class="truncate text-sm font-medium text-highlighted">{{ field.title || field.key }}</div>
            <div class="text-xs text-muted">
              <span class="font-mono">{{ field.key }}</span>
              <span aria-hidden="true"> · </span>
              <span>{{ field.kind }}</span>
              <span aria-hidden="true"> · </span>
              <span>Search mode: {{ searchMode(field) }}</span>
            </div>
          </div>
          <USwitch
            :id="`schema-filterable-${field.id}`"
            :model-value="field.search?.filterable === true"
            :label="`Filterable: ${field.title || field.key}`"
            :description="`${field.key}, ${field.kind}, current search mode ${searchMode(field)}`"
            :aria-label="`Filterable for ${field.title || field.key} (${field.key})`"
            @update:model-value="value => updateFilterable(field.id, value)"
          />
        </div>
      </div>
    </div>
  </section>
</template>
