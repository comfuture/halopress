<script setup lang="ts">
import { NodeViewContent, NodeViewWrapper, type NodeViewProps } from '@tiptap/vue-3'
import { boxStyle } from '~~/shared/box'
import { isSafePageUrl } from '~~/shared/page-blocks'
import { addCardAction, setCardImage } from './composition'

const props = defineProps<NodeViewProps>()
const imageOpen = ref(false)
const actionOpen = ref(false)
const label = ref('')
const href = ref('')
const hasImage = computed(() => props.node.firstChild?.type.name === 'image')
const valid = computed(() => !!label.value.trim() && !!href.value.trim() && isSafePageUrl(href.value.trim()))

function setImage(id: string | null) {
  const pos = props.getPos()
  if (pos == null) return
  setCardImage(props.editor, pos, id)
  imageOpen.value = false
}

function addAction() {
  const pos = props.getPos()
  if (pos == null || !valid.value) return
  if (!addCardAction(props.editor, pos, label.value.trim(), href.value.trim())) return
  actionOpen.value = false
  label.value = ''
  href.value = ''
}
</script>

<template>
  <NodeViewWrapper as="article" class="halo-box" :style="boxStyle('card', node.attrs.appearance)">
    <div v-if="editor.isEditable" contenteditable="false" class="flex flex-wrap gap-1" :class="hasImage ? 'absolute right-2 top-2 z-1' : 'mb-2'">
      <UPopover v-model:open="imageOpen">
        <UButton
          :icon="hasImage ? 'i-lucide-image' : 'i-lucide-image-plus'"
          :aria-label="hasImage ? 'Replace image' : 'Add image'" :label="hasImage ? undefined : 'Add image'"
          size="sm" color="neutral" :variant="hasImage ? 'solid' : 'soft'"
        />
        <template #content>
          <CmsAssetPicker label="Card image" image-only :model-value="null" class="w-64 p-3" @update:model-value="setImage" />
        </template>
      </UPopover>
      <UButton v-if="hasImage" icon="i-lucide-x" type="button" aria-label="Remove image" size="sm" variant="solid" color="neutral" @mousedown.prevent @click.stop="setImage(null)" />
    </div>
    <NodeViewContent class="halo-card-body" />
    <div v-if="editor.isEditable" contenteditable="false" class="mt-3">
      <UPopover v-model:open="actionOpen">
        <UButton icon="i-lucide-plus" label="Add action" size="xs" color="neutral" variant="soft" />
        <template #content>
          <form class="w-64 space-y-2 p-3" @submit.prevent="addAction">
            <UInput v-model="label" class="w-full" placeholder="Button label" aria-label="Button label" autofocus />
            <UInput v-model="href" class="w-full" placeholder="/path or https://…" aria-label="Button URL" :maxlength="2048" />
            <UButton type="submit" label="Add button" :disabled="!valid" />
          </form>
        </template>
      </UPopover>
    </div>
  </NodeViewWrapper>
</template>
