<script setup lang="ts">
import { collectionHref } from '~~/shared/collection-filters'
import { SITE_MENU_MAX_EXACT_SET_VALUES, SITE_MENU_MAX_SOURCE_RESULTS, type SiteMenuSource, type SiteMenuSourceOptionsResponse } from '~~/shared/site-menu'

const model = defineModel<Extract<SiteMenuSource, { type: 'fieldOptions' }>>({ required: true })
const props = defineProps<{ options?: SiteMenuSourceOptionsResponse | null, capacity?: number }>()
const schemas = computed(() => props.options?.schemas.map(({ label, schemaKey }) => ({ label, value: schemaKey })) ?? [])
const fields = computed(() => props.options?.schemas.find(item => item.schemaKey === model.value.schemaKey)
  ?.fields.filter(item => item.kind === 'enum') ?? [])
const field = computed(() => fields.value.find(item => item.fieldId === model.value.fieldId))
const combined = computed(() => model.value.combinedLabel != null)
const limit = computed(() => combined.value ? SITE_MENU_MAX_EXACT_SET_VALUES : Math.min(props.capacity ?? SITE_MENU_MAX_SOURCE_RESULTS, SITE_MENU_MAX_SOURCE_RESULTS))
const choices = computed(() => field.value?.enumValues ?? [])
const visible = computed(() => model.value.values ?? choices.value.map(item => item.value))
const invalid = computed(() => visible.value.some(value => !choices.value.some(option => option.value === value)))
function selectSchema(schemaKey: string) {
  const first = props.options?.schemas.find(item => item.schemaKey === schemaKey)?.fields.find(item => item.kind === 'enum' && item.filterable)
  model.value = { ...model.value, schemaKey, fieldId: first?.fieldId ?? '', values: undefined, combinedLabel: undefined }
}
function move(index: number, step: number) {
  const values = [...visible.value]
  const value = values.splice(index, 1)[0]!
  values.splice(index + step, 0, value)
  model.value = { ...model.value, values }
}
</script>

<template>
  <div class="space-y-3">
    <div class="grid min-w-0 gap-3 sm:grid-cols-2">
      <UFormField label="Collection" required>
        <USelect :model-value="model.schemaKey" :items="schemas" placeholder="Collection" class="w-full" @update:model-value="selectSchema" />
      </UFormField>
      <UFormField label="Group by field" required>
        <USelect :model-value="model.fieldId" :items="fields.map(item => ({ label: item.label, value: item.fieldId }))" placeholder="Field" class="w-full" @update:model-value="model = { ...model, fieldId: $event, values: undefined, combinedLabel: undefined }" />
      </UFormField>
    </div>
    <template v-if="model.schemaKey">
      <UButton v-if="!fields.length" :to="'/_desk/schemas/' + model.schemaKey" size="sm" variant="link">Add an enum field</UButton>
      <UButton v-else :to="'/_desk/schemas/' + model.schemaKey + '/settings#collection-design'" size="sm" variant="link">
        {{ field && !field.filterable ? 'Enable filtering and publish' : 'Configure lists and filters' }}
      </UButton>
    </template>
    <p v-if="field?.filterIssue" role="alert" class="text-sm text-warning">{{ field.filterIssue }}</p>
    <template v-else-if="field?.filterable">
      <UFormField label="Options">
        <USelectMenu :model-value="model.values ?? []" :items="choices" value-key="value" multiple placeholder="All options in Schema order" class="w-full"
          @update:model-value="model = { ...model, values: $event.length ? $event : undefined, combinedLabel: $event.length ? model.combinedLabel : undefined }" />
      </UFormField>
      <UCheckbox v-if="model.values" :model-value="combined" label="Combine into one link"
        @update:model-value="model = { ...model, combinedLabel: $event ? field.label : undefined }" />
      <UFormField v-if="combined" label="Link label" required>
        <UInput v-model="model.combinedLabel" class="w-full" maxlength="80" />
      </UFormField>
      <p v-if="invalid" role="alert" class="text-sm text-error">Some options were removed. Update your selection.</p>
      <p v-else-if="visible.length > limit" role="alert" class="text-sm text-warning">Choose up to {{ limit }} options or use another menu.</p>
      <a v-else-if="combined" class="block break-all text-xs text-primary underline" target="_blank" rel="noopener noreferrer"
        :href="collectionHref(model.schemaKey, { [field.fieldKey]: visible })">
        {{ collectionHref(model.schemaKey, { [field.fieldKey]: visible }) }}
      </a>
      <ol v-if="!combined" class="divide-y divide-default">
        <li v-for="(value, index) in visible.slice(0, limit)" :key="value" class="flex items-center gap-2 py-1">
          <a class="min-w-0 flex-1 text-sm hover:underline" :href="collectionHref(model.schemaKey, { [field.fieldKey]: [value] })" target="_blank" rel="noopener noreferrer">
            {{ choices.find(option => option.value === value)?.label || value }}
            <span class="block truncate text-xs text-muted">{{ collectionHref(model.schemaKey, { [field.fieldKey]: [value] }) }}</span>
          </a>
          <UButton variant="ghost" color="neutral" size="xs" icon="i-lucide-arrow-up" :disabled="index === 0" :aria-label="'Move ' + value + ' up'" @click="move(index, -1)" />
          <UButton variant="ghost" color="neutral" size="xs" icon="i-lucide-arrow-down" :disabled="index + 1 === visible.length" :aria-label="'Move ' + value + ' down'" @click="move(index, 1)" />
        </li>
      </ol>
      <UButton v-if="model.values" variant="link" size="sm" @click="model = { ...model, values: undefined, combinedLabel: undefined }">Reset to Schema order</UButton>
    </template>
  </div>
</template>
