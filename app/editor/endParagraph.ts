import { Extension } from '@tiptap/core'
import { closeHistory } from '@tiptap/pm/history'
import { NodeSelection, Plugin, Selection, TextSelection } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'

// Keep the space below the last block available without adding synthetic
// paragraphs to saved documents, previews or history when an editor mounts.
export function continueAtEnd(view: EditorView) {
  if (!view.editable || view.composing) return false
  const { doc, schema, tr } = view.state
  const last = doc.lastChild
  if (last?.type.name !== 'paragraph' || last.content.size) {
    tr.insert(doc.content.size, schema.node('paragraph'))
    closeHistory(tr)
  }
  tr.setSelection(TextSelection.create(tr.doc, tr.doc.content.size - 1))
  view.dispatch(tr.scrollIntoView())
  view.focus()
  return true
}

export const EndParagraph = Extension.create({
  name: 'endParagraph',
  priority: 10,
  addProseMirrorPlugins() {
    return [new Plugin({
      props: {
        handleDOMEvents: {
          mousedown(view, event) {
            if (event.target !== view.dom || event.button !== 0 || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return false
            const last = view.dom.lastElementChild
            if (!last || event.clientY < last.getBoundingClientRect().bottom || !continueAtEnd(view)) return false
            event.preventDefault()
            return true
          }
        },
        handleKeyDown(view, event) {
          if (event.isComposing || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return false
          const { selection, doc } = view.state
          if (selection instanceof NodeSelection && selection.to === doc.content.size) {
            return (event.key === 'ArrowDown' || event.key === 'Enter') && continueAtEnd(view)
          }
          if (event.key !== 'ArrowDown' || !selection.empty || !selection.eq(Selection.atEnd(doc))) return false
          if (doc.lastChild?.type.name === 'paragraph' && !doc.lastChild.content.size) return false
          return continueAtEnd(view)
        }
      }
    })]
  }
})
