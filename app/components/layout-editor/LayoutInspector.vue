<script setup lang="ts">
import { columnCounts } from '~~/shared/composition'
import LayoutLinkField from './LayoutLinkField.vue'
import {
  canGroupLayoutType, layoutElementRegistry, resizeLayoutColumns, sameLayoutParent,
  type LayoutDocument,
  type LayoutParent,
  type LayoutElement,
  type LayoutElementProps,
  type LayoutIntro,
  type LayoutRegionKey,
  type LayoutViewport
} from '~~/shared/site-layout'
import type { SiteMenuAdminResource } from '~~/shared/site-menu'

const props = defineProps<{
  document: LayoutDocument
  viewport: LayoutViewport
  selectedRegionId: LayoutRegionKey
  selectedElementId?: string
  menuSets: SiteMenuAdminResource[]
  menuPending: boolean
}>()
const emit = defineEmits<{
  chooseImage: [id: string]
  requestIntro: [parentId: string, type: LayoutIntro['type']]
  updateDocument: [document: LayoutDocument]
  updateElement: [elementId: string, props: LayoutElement['props']]
  selectRegion: [regionId: LayoutRegionKey]
  moveElement: [elementId: string, regionId: LayoutRegionKey, index: number, direction?: 'up' | 'down', parent?: LayoutParent]
  duplicateElement: [elementId: string]
  removeElement: [elementId: string]
}>()

const selectedElement = computed(() => selectedLayoutElement(props.document, props.selectedElementId))
const isContainer = computed(() => selectedElement.value?.type === 'columns' || selectedElement.value?.type === 'grouper')
const descriptor = computed(() => selectedElement.value ? layoutElementRegistry[selectedElement.value.type] : null)
const selectedRegion = computed(() => props.document.grid.regions.find(region => region.id === props.selectedRegionId) ?? null)
const regionOptions = computed(() => props.document.grid.regions.map(region => ({
  label: displayName(region.id),
  value: region.id
})))
const locations = computed(() => {
  const selected = selectedElement.value
  const options: { label: string, value: string, region: LayoutRegionKey, parent?: LayoutParent }[] = []
  if (!selected) return options
  const children = props.document.elements.filter(item => item.parent?.id === selected.id)
  for (const region of allowedLayoutRegions(props.document, selected.type)) {
    if (!children.every(child => layoutElementRegistry[child.type].allowedRegions.includes(region))) continue
    const name = displayName(region)
    options.push({ label: name, value: region, region })
    if (!canGroupLayoutType(selected.type)) continue
    const containers = layoutElementsInRegion(props.document, region).filter(item => item.type === 'grouper' || item.type === 'columns')
    containers.forEach((item, index) => {
      const count = item.type === 'columns' ? item.props.count : 1
      const label = count === 1 ? 'Group' : 'Columns'
      const position = containers.length > 1 ? ' ' + (index + 1) : ''
      for (let column = 0; column < count; column++) {
        options.push({
          label: name + ' / ' + label + position + (count > 1 ? ' / ' + (column + 1) : ''),
          region, value: item.id + ':' + column, parent: { id: item.id, column }
        })
      }
    })
  }
  return options
})
const location = computed(() => locations.value.find(item =>
  item.region === selectedElement.value?.region && sameLayoutParent(item.parent, selectedElement.value?.parent)))
const siblings = computed(() => selectedElement.value ? layoutElementsInRegion(props.document, selectedElement.value.region, selectedElement.value.parent) : [])
const selectedIndex = computed(() => siblings.value.findIndex(element => element.id === selectedElement.value?.id))
const menuOptions = computed(() => props.menuSets.map(menu => ({
  label: menu.name,
  value: menu.id,
  description: menu.malformedStoredValue ? 'Needs repair' : undefined,
  disabled: menu.malformedStoredValue
})))
const selectedMenuMissing = computed(() => {
  const element = selectedElement.value
  return element?.type === 'menu'
    && !props.menuPending
    && !props.menuSets.some(menu => menu.id === element.props.menuSetId)
})

function updateGrid(key: 'maxWidth' | 'gap', value: string) {
  const next = structuredClone(props.document)
  ;(next.grid as any)[key] = value
  emit('updateDocument', next)
}

function updateRegionFlow(value: string) {
  const next = structuredClone(props.document)
  const region = next.grid.regions.find(candidate => candidate.id === props.selectedRegionId)
  if (!region) return
  region.flow = value as typeof region.flow
  emit('updateDocument', next)
}

function updatePlacement(viewport: LayoutViewport, key: 'row' | 'column' | 'span', value: number | undefined) {
  if (!Number.isInteger(value)) return
  const next = structuredClone(props.document)
  const region = next.grid.regions.find(candidate => candidate.id === props.selectedRegionId)
  if (!region) return
  region.placement[viewport][key] = value!
  emit('updateDocument', next)
}

function updateVisibility(viewport: LayoutViewport, value: string) {
  const next = structuredClone(props.document)
  const region = next.grid.regions.find(candidate => candidate.id === props.selectedRegionId)
  if (!region) return
  region.placement[viewport].visibility = value as 'visible' | 'hidden'
  emit('updateDocument', next)
}

function fieldValue(key: string) {
  return selectedElement.value ? Reflect.get(selectedElement.value.props, key) : undefined
}

function numberFieldValue(key: string) {
  const value = fieldValue(key)
  return typeof value === 'number' ? value : undefined
}

function stringFieldValue(key: string) {
  const value = fieldValue(key)
  return typeof value === 'string' ? value : ''
}

function displayName(value: string) {
  return value.replaceAll('-', ' ').replace(/^./, letter => letter.toUpperCase())
}

function fieldOptions(options: readonly { label: string, value: string | number }[] | undefined) {
  return options?.map(option => ({ ...option, label: displayName(option.label) })) ?? []
}

function updateElementProperty(key: string, value: unknown) {
  const element = selectedElement.value
  if (!element) return
  const next = structuredClone(element.props) as Record<string, unknown>
  if (value === undefined || value === null || (value === '' && key !== 'alt')) delete next[key]
  else next[key] = value
  emit('updateElement', element.id, next as LayoutElementProps<typeof element.type>)
}

function updateIntro(index: number, alt?: string) {
  const element = selectedElement.value
  if (element?.type !== 'table-of-contents' && element?.type !== 'page-list') return
  const intro = structuredClone(element.props.intro ?? [])
  const item = intro[index]
  if (alt === undefined) intro.splice(index, 1)
  else if (item?.type === 'image') item.props.alt = alt
  updateElementProperty('intro', intro.length ? intro : undefined)
}

function moveTo(value: string) {
  const element = selectedElement.value
  const target = locations.value.find(item => item.value === value)
  if (!element || !target || value === location.value?.value) return
  const index = layoutElementsInRegion(props.document, target.region, target.parent).length
  emit('moveElement', element.id, target.region, index, undefined, target.parent)
}
</script>

<template>
  <div class="h-full min-h-0 overflow-y-auto p-4">
    <div v-if="selectedElement && descriptor" class="space-y-3" data-layout-element-inspector>
      <div>
        <div class="flex items-center gap-2">
          <UIcon :name="descriptor.icon" class="size-5 text-muted" />
          <h3 class="font-semibold text-highlighted">{{ descriptor.label }}</h3>
        </div>
      </div>

      <UFormField label="Region">
        <USelect
          :model-value="location?.value"
          :items="locations"
          value-key="value"
          class="w-full"
          data-layout-inspector-region
          @update:model-value="moveTo(String($event))"
        />
      </UFormField>

      <div class="grid grid-cols-2 gap-1" role="group" aria-label="Element movement">
        <UButton
          type="button"
          icon="i-lucide-arrow-up"
          color="neutral"
          variant="outline"
          :disabled="selectedIndex <= 0"
          size="sm"
          :data-layout-element-id="selectedElement.id"
          data-layout-move="up"
          @click="emit('moveElement', selectedElement.id, selectedElement.region, selectedIndex - 1, 'up', selectedElement.parent)"
        >
          Move up
        </UButton>
        <UButton
          type="button"
          icon="i-lucide-arrow-down"
          color="neutral"
          variant="outline"
          :disabled="selectedIndex < 0 || selectedIndex >= siblings.length - 1"
          size="sm"
          :data-layout-element-id="selectedElement.id"
          data-layout-move="down"
          @click="emit('moveElement', selectedElement.id, selectedElement.region, selectedIndex + 1, 'down', selectedElement.parent)"
        >
          Move down
        </UButton>
      </div>

      <template v-for="field in descriptor.inspectorFields" :key="field.key">
        <UFormField :label="field.label">
          <USelect
            v-if="field.control === 'select'"
            :model-value="fieldValue(field.key)"
            :items="fieldOptions(field.options)"
            value-key="value"
            class="w-full"
            :data-layout-property="field.key"
            @update:model-value="updateElementProperty(field.key, $event)"
          />
          <UInputNumber
            v-else-if="field.control === 'integer'"
            :model-value="numberFieldValue(field.key)"
            :min="field.minimum"
            :max="field.maximum"
            class="w-full"
            :data-layout-property="field.key"
            @update:model-value="updateElementProperty(field.key, $event)"
          />
          <USelectMenu
            v-else-if="field.control === 'resource' && field.resourceType === 'menu-set'"
            :model-value="stringFieldValue(field.key)"
            :items="menuOptions"
            value-key="value"
            class="w-full"
            :loading="menuPending"
            placeholder="Choose a Menu set"
            data-layout-menu-picker
            @update:model-value="updateElementProperty(field.key, $event)"
          />
        </UFormField>
        <UAlert
          v-if="field.control === 'resource' && selectedMenuMissing"
          title="Referenced Menu set is missing"
          :description="`The stable ID ${fieldValue(field.key)} is unavailable. Choose another Menu set before saving.`"
          color="error"
          variant="subtle"
          icon="i-lucide-link-2-off"
          data-layout-menu-missing
        />
      </template>

      <template v-if="selectedElement.type === 'columns'">
        <UFormField label="Columns per row">
          <UFieldGroup class="w-full">
            <UButton v-for="count in columnCounts" :key="count" :label="String(count)" color="neutral"
              class="flex-1 justify-center" variant="outline" active-variant="solid"
              :aria-pressed="count === selectedElement.props.count" :active="count === selectedElement.props.count"
              @click="emit('updateDocument', resizeLayoutColumns(document, selectedElement.id, count))"
            />
          </UFieldGroup>
        </UFormField>
        <UFormField v-if="selectedElement.props.count === 2" label="Widths">
          <UFieldGroup class="w-full">
            <UButton v-for="(label, ratio) in { even: '1:1', wideLeft: '2:1', wideRight: '1:2' }" :key="ratio"
              :label="label" class="flex-1 justify-center" color="neutral" variant="outline" active-variant="solid"
              :active="selectedElement.props.ratio === ratio" @click="updateElementProperty('ratio', ratio)"
            />
          </UFieldGroup>
        </UFormField>
        <UFormField label="Columns on narrow screens">
          <UInputNumber :model-value="selectedElement.props.narrow" class="w-full" :min="1" :max="selectedElement.props.count"
            @update:model-value="updateElementProperty('narrow', $event)"
          />
        </UFormField>
      </template>
      <template v-if="selectedElement.type === 'image'">
        <UButton label="Replace image" color="neutral" variant="outline" icon="i-lucide-image" @click="emit('chooseImage', selectedElement.id)" />
        <UFormField label="Alternative text">
          <UInput :model-value="selectedElement.props.alt" class="w-full" :maxlength="500" @update:model-value="updateElementProperty('alt', $event)" />
        </UFormField>
      </template>
      <LayoutLinkField
        v-if="selectedElement.type === 'image' || selectedElement.type === 'paragraph' || selectedElement.type === 'heading'"
        :key="selectedElement.id" :href="selectedElement.props.href" @change="updateElementProperty('href', $event)"
      />
      <section v-if="selectedElement.type === 'table-of-contents' || selectedElement.type === 'page-list'" class="space-y-2">
        <h4 class="text-sm font-medium">Introduction</h4>
        <div v-for="(entry, i) in selectedElement.props.intro" :key="i" class="flex min-w-0 items-center gap-1">
          <UInput v-if="entry.type === 'image'" :model-value="entry.props.alt" aria-label="Alternative text" placeholder="Alternative text" :maxlength="500" @update:model-value="updateIntro(i, String($event))" />
          <span v-else class="min-w-0 grow truncate text-sm">{{ entry.props.text || layoutElementRegistry[entry.type].label }}</span>
          <UButton color="neutral" variant="ghost" icon="i-lucide-x" :aria-label="'Remove introduction block ' + (i + 1)" @click="updateIntro(i)" />
        </div>
        <div v-if="(selectedElement.props.intro?.length ?? 0) < 4" class="flex gap-1">
          <UButton
            v-for="kind in (['heading', 'paragraph', 'image'] as const)" :key="kind"
            color="neutral" size="sm" variant="soft" :aria-label="'Add introduction ' + kind"
            :label="kind === 'paragraph' ? 'Text' : layoutElementRegistry[kind].label"
            @click="emit('requestIntro', selectedElement.id, kind)"
          />
        </div>
      </section>
      <div v-if="descriptor.deletion !== 'required'" class="flex flex-wrap gap-2 border-t border-muted pt-4">
        <UButton
          type="button"
          icon="i-lucide-copy"
          color="neutral"
          variant="outline"
          @click="emit('duplicateElement', selectedElement.id)"
        >
          Duplicate
        </UButton>
        <UButton
          type="button"
          :icon="isContainer ? 'i-lucide-ungroup' : 'i-lucide-trash-2'"
          :color="isContainer ? 'neutral' : 'error'"
          variant="outline"
          @click="emit('removeElement', selectedElement.id)"
        >
          {{ isContainer ? 'Ungroup' : 'Delete' }}
        </UButton>
      </div>
    </div>

    <div v-else class="space-y-3" data-layout-properties-inspector>
      <div>
        <h3 class="font-semibold text-highlighted">Layout properties</h3>
      </div>
      <UFormField label="Maximum width">
        <USelect
          :model-value="document.grid.maxWidth"
          :items="['content', 'wide', 'full']"
          class="w-full"
          @update:model-value="updateGrid('maxWidth', String($event))"
        />
      </UFormField>
      <UFormField label="Gap">
        <USelect
          :model-value="document.grid.gap"
          :items="['none', 'compact', 'comfortable', 'spacious']"
          class="w-full"
          @update:model-value="updateGrid('gap', String($event))"
        />
      </UFormField>
      <UFormField label="Selected region">
        <USelect
          :model-value="selectedRegionId"
          :items="regionOptions"
          value-key="value"
          class="w-full"
          @update:model-value="emit('selectRegion', $event as LayoutRegionKey)"
        />
      </UFormField>
      <template v-if="selectedRegion">
        <UFormField label="Region flow">
          <USelect
            :model-value="selectedRegion.flow"
            :items="['start', 'center', 'end', 'space-between'].map(value => ({ label: displayName(value), value }))"
            class="w-full"
            @update:model-value="updateRegionFlow(String($event))"
          />
        </UFormField>
        <fieldset :key="viewport" class="space-y-3 border-t border-muted pt-3">
          <legend class="px-1 text-sm font-medium capitalize text-highlighted">{{ viewport }}</legend>
          <div class="grid grid-cols-3 gap-2">
            <UFormField label="Row">
              <UInputNumber :model-value="selectedRegion.placement[viewport].row" :min="1" :max="12" @update:model-value="updatePlacement(viewport, 'row', $event)" />
            </UFormField>
            <UFormField label="Column">
              <UInputNumber :model-value="selectedRegion.placement[viewport].column" :min="1" :max="12" @update:model-value="updatePlacement(viewport, 'column', $event)" />
            </UFormField>
            <UFormField label="Span">
              <UInputNumber :model-value="selectedRegion.placement[viewport].span" :min="1" :max="12" @update:model-value="updatePlacement(viewport, 'span', $event)" />
            </UFormField>
          </div>
          <UFormField label="Visibility">
            <USelect
              :model-value="selectedRegion.placement[viewport].visibility"
              :items="['visible', 'hidden']"
              class="w-full"
              :disabled="selectedRegion.id === 'content'"
              @update:model-value="updateVisibility(viewport, String($event))"
            />
          </UFormField>
        </fieldset>
      </template>
    </div>
  </div>
</template>
