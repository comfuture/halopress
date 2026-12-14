import { Node } from '@tiptap/core'
import { Plugin } from '@tiptap/pm/state'
import { feedSchema, isFeedBlock } from '../../../shared/content-list'

export const ContentListNode = Node.create({
  name: 'contentList',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    const defaults = feedSchema(this.name).parse({ id: 'new', schemaKey: 'article' })
    return Object.fromEntries(Object.entries(defaults).map(([key, value]) =>
      [key, { default: key === 'id' ? null : value, rendered: false }]))
  },
  renderHTML: () => ['section', { 'data-content-list': '' }, 'Content List'],
  addProseMirrorPlugins() {
    // Duplication can also happen through an enclosing column or a whole segment.
    return [new Plugin({
      appendTransaction(transactions, _oldState, { doc, tr }) {
        if (!transactions.some(transaction => transaction.docChanged)) return
        const seen = new Set<string>()
        doc.descendants((node, pos) => {
          if (!isFeedBlock(node.type.name)) return
          const id = node.attrs.id
          if (!id || seen.has(id)) {
            tr.setNodeMarkup(pos, undefined, { ...node.attrs, id: crypto.randomUUID() })
          } else seen.add(id)
        })
        if (tr.docChanged) return tr
      }
    })]
  }
})

export const ContentPreviewNode = ContentListNode.extend({
  name: 'contentPreview',
  renderHTML: () => ['section', { 'data-content-preview': '' }, 'Content Preview'],
  // The Content List plugin assigns IDs across both block types.
  addProseMirrorPlugins: () => []
})
