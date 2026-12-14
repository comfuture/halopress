import { VueNodeViewRenderer } from '@tiptap/vue-3'
import { markRaw } from 'vue'
import type { EditorProfile } from './profiles'
import { ContentListNode } from './page/ContentList'
import ContentListNodeView from './page/ContentListNodeView.vue'
import { EndParagraph } from './endParagraph'
import { Card } from './composition'
import ImageUpload from './RichEditorImageUpload'
import CardNodeView from './CardNodeView.vue'
import RichEditorImageUploadNode from './RichEditorImageUploadNode.vue'

export function interactiveExtensions(profile: EditorProfile, editable = true) {
  const extensions = profile.extensions.map((extension) => {
    if (editable && extension.name === 'contentList') {
      return markRaw(ContentListNode.extend({ addNodeView: () => VueNodeViewRenderer(ContentListNodeView) }))
    }
    if (editable && extension.name === 'card') {
      return markRaw(Card.extend({ addNodeView: () => VueNodeViewRenderer(CardNodeView) }))
    }
    if (editable && extension.name === 'imageUpload') {
      return markRaw(ImageUpload.extend({ addNodeView: () => VueNodeViewRenderer(RichEditorImageUploadNode) }))
    }
    return markRaw(extension)
  })
  if (editable) extensions.push(markRaw(EndParagraph))
  return markRaw(extensions)
}
