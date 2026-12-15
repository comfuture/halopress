import { Node, type Editor } from '@tiptap/core'
import { createTable } from '@tiptap/extension-table'
import { Fragment, type Node as DocumentNode } from '@tiptap/pm/model'
import { NodeSelection, TextSelection } from '@tiptap/pm/state'
import { closeHistory } from '@tiptap/pm/history'
import { contentPreviewSchema, isFeedBlock, MAX_FEED_OFFSET } from '../../shared/content-list'
import { isSafePageUrl } from '../../shared/page-blocks'
import { boxAppearance, boxDefaults, boxStyle, imageRatios, readBoxColor, type BoxAppearance, type BoxKind } from '../../shared/box'
import { calloutTone, columnCounts, columnRatio, compositionTags, narrowColumns } from '../../shared/composition'

export const insertItems = [
  { kind: 'segment', label: 'Segment', icon: 'i-lucide-square-dashed' },
  { kind: 'card', label: 'Card', icon: 'i-lucide-panels-top-left' },
  { kind: 'callout', label: 'Callout', icon: 'i-lucide-message-square-text' },
  { kind: 'disclosure', label: 'Toggle / FAQ', icon: 'i-lucide-list-collapse' },
  { kind: 'columns', label: 'Columns', icon: 'i-lucide-columns-2' }
] as const

// Editable surfaces use EndParagraph so loading a document never mutates it.
export const editorStarterKit = { trailingNode: false } as const

export const feedItems = [
  { kind: 'contentPreview', label: 'Content Preview', icon: 'i-lucide-panels-top-left' },
  { kind: 'contentList', label: 'Content List', icon: 'i-lucide-newspaper' }
] as const
const propertyItems = [...insertItems, ...feedItems]

export const palette = [
  ...insertItems,
  ...feedItems,
  { kind: 'imageUpload', label: 'Image', icon: 'i-lucide-image' },
  { kind: 'table', label: 'Table', icon: 'i-lucide-table' },
  { kind: 'taskList', label: 'Checklist', icon: 'i-lucide-list-checks' },
  { kind: 'horizontalRule', label: 'Divider', icon: 'i-lucide-separator-horizontal' }
] as const

export type PaletteKind = typeof palette[number]['kind']

function createBox(kind: BoxKind) {
  const tag = compositionTags[kind]
  return Node.create({
    name: kind,
    group: 'block',
    content: kind === 'card' ? 'block+ cardActions?' : 'block+',
    defining: true,
    addAttributes: () => ({
      appearance: {
        default: boxDefaults[kind],
        parseHTML: (element) => {
          const style = element.style
          return boxAppearance(kind, {
            radius: Number.parseInt(style.borderRadius),
            padding: Number.parseInt(style.getPropertyValue('--card-padding') || style.padding),
            imageRatio: (Object.keys(imageRatios) as (keyof typeof imageRatios)[]).find(key =>
              imageRatios[key] === style.getPropertyValue('--card-ratio').trim()),
            borderWidth: Number.parseInt(style.borderWidth),
            borderColor: readBoxColor(style.getPropertyValue('--box-border')),
            background: readBoxColor(style.getPropertyValue('--box-fill')),
            foreground: readBoxColor(style.getPropertyValue('--box-ink')),
            shadow: !!style.boxShadow
          })
        }
      }
    }),
    parseHTML: () => [{ tag: `${tag}.halo-box` }],
    renderHTML: ({ node }) => [tag, {
      class: 'halo-box',
      style: boxStyle(kind, node.attrs.appearance),
      'data-href': node.attrs.href
    }, 0]
  })
}

export const Card = createBox('card').extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      href: {
        default: null,
        parseHTML: (element) => {
          const href = element.dataset.href ?? element.querySelector(':scope > a.halo-card-link')?.getAttribute('href')
          return href && href.length <= 2048 && isSafePageUrl(href) ? href : null
        }
      }
    }
  },
  addKeyboardShortcuts() {
    return {
      Enter: () => {
        const { $from, empty } = this.editor.state.selection
        if (!empty || $from.depth < 2 || $from.node(-1).type.name !== 'card') return false
        if ($from.parent.type.name !== 'heading' || $from.parentOffset !== $from.parent.content.size) return false
        const next = this.editor.state.doc.nodeAt($from.after())
        if (next?.type.name !== 'paragraph' || next.content.size) return false
        return this.editor.commands.setTextSelection($from.after() + 1)
      }
    }
  }
})

const CardActions = Node.create({
  name: 'cardActions',
  content: 'text*',
  marks: 'link',
  parseHTML: () => [{ tag: 'div.halo-card-actions' }],
  renderHTML: () => ['div', { class: 'halo-card-actions' }, 0]
})

export function setCardImage(editor: Editor, pos: number, assetId: string | null) {
  const { doc, schema, tr } = editor.state
  const card = doc.nodeAt(pos)
  if (card?.type.name !== 'card') return false
  const cover = card.firstChild?.type.name === 'image' ? card.firstChild : null
  const from = pos + 1
  const to = from + (cover?.nodeSize ?? 0)
  if (assetId) {
    tr.replaceWith(from, to, schema.node('image', { src: `/assets/${assetId}/raw` }))
  } else if (cover) {
    tr.delete(from, to)
  } else {
    return false
  }
  editor.view.dispatch(closeHistory(tr))
  return true
}

// Action labels are editable text. The URL stays on the standard link mark.
export function addCardAction(editor: Editor, position: number, label: string, href: string) {
  const { doc, schema, tr } = editor.state
  const card = doc.nodeAt(position)
  if (card?.type.name !== 'card' || !label.trim() || !href || !isSafePageUrl(href)) return false
  const end = position + card.nodeSize - 1
  const link = schema.text(label, [schema.mark('link', { href, target: '_self' })])
  const last = card.lastChild
  if (last?.type.name === 'cardActions') {
    tr.insert(end - 1, last.content.size ? [schema.text(' '), link] : link)
  } else {
    tr.insert(end, schema.node('cardActions', null, link))
  }
  editor.view.dispatch(closeHistory(tr))
  return true
}

const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,
  addAttributes: () => ({
    tone: { default: 'note', parseHTML: element => calloutTone(element.dataset.tone) }
  }),
  parseHTML: () => [{ tag: 'aside.halo-callout' }],
  renderHTML: ({ node }) => ['aside', { class: 'halo-callout', 'data-tone': calloutTone(node.attrs.tone) }, 0]
})

const Columns = Node.create({
  name: 'columns',
  group: 'block',
  content: 'column{2,6}',
  defining: true,
  addAttributes: () => ({
    narrow: {
      default: 1,
      parseHTML: element => element.dataset.narrow ? narrowColumns(Number(element.dataset.narrow), 6) : null
    },
    ratio: { default: 'even', parseHTML: element => columnRatio(element.dataset.ratio) }
  }),
  parseHTML: () => [{ tag: 'div.halo-columns' }],
  renderHTML: ({ node }) => ['div', {
    class: 'halo-columns',
    'data-narrow': narrowColumns(node.attrs.narrow, node.childCount),
    'data-ratio': columnRatio(node.attrs.ratio)
  }, 0]
})

const Column = Node.create({
  name: 'column',
  content: 'block+',
  isolating: true,
  selectable: false,
  parseHTML: () => [{ tag: 'div.halo-column' }],
  renderHTML: () => ['div', { class: 'halo-column' }, 0]
})

// Both parts stay visible while writing. The published document uses native details/summary.
const Disclosure = Node.create({
  name: 'disclosure',
  group: 'block',
  content: 'disclosureTitle block+',
  defining: true,
  parseHTML: () => [{ tag: 'div.halo-disclosure' }, { tag: 'details.halo-disclosure' }],
  renderHTML: () => ['div', { class: 'halo-disclosure' }, 0]
})

const DisclosureTitle = Node.create({
  name: 'disclosureTitle',
  content: 'inline*',
  selectable: false,
  parseHTML: () => [{ tag: 'div.halo-summary' }, { tag: 'summary' }],
  renderHTML: () => ['div', { class: 'halo-summary' }, 0],
  addKeyboardShortcuts() {
    return {
      Enter: () => {
        const { $from } = this.editor.state.selection
        if ($from.parent.type !== this.type) return false
        return this.editor.commands.setTextSelection($from.after() + 1)
      }
    }
  }
})

export const compositionExtensions = [createBox('segment'), Card, CardActions, Callout, Columns, Column, Disclosure, DisclosureTitle]
  .map(extension => ({ key: extension.name, create: () => extension.configure({}) }))

// Wrap selected blocks without re-creating their text or marks. A caret in a
// non-empty paragraph inserts after it, leaving the author's sentence intact.
export function insertComposition(editor: Editor, kind: PaletteKind, position?: number) {
  return editor.chain().command(({ tr }) => {
    const { $from, $to, empty } = tr.selection
    const range = $from.blockRange($to, node => {
      if (node.type.name === 'card' && $to.parent.type.name === 'cardActions') return false
      if (node.type.name === 'disclosure' && $from.parent.type.name === 'disclosureTitle') return false
      return ['doc', 'column', 'segment', 'card', 'callout', 'disclosure'].includes(node.type.name)
    })
    if (!range) return false
    const { schema } = editor
    if (!schema.nodes[kind]) return false
    const paragraph = schema.node('paragraph')
    const wrap = position === undefined && ((!empty && insertItems.some(item => item.kind === kind))
      || ($from.parent.type.name === 'paragraph' && !$from.parent.content.size && $from.depth === range.depth + 1))
    const start = position ?? (wrap ? range.start : range.end)
    const end = position ?? range.end
    const body = wrap ? tr.doc.slice(start, end).content : Fragment.from(paragraph)
    const column = (content: Fragment) => schema.node('column', null, content)
    const create = () => {
      switch (kind) {
        case 'contentPreview':
        case 'contentList': return schema.node(kind, { id: crypto.randomUUID() })
        case 'columns': return schema.node(kind, null, [column(body), column(Fragment.from(paragraph))])
        case 'disclosure': return schema.node(kind, null, Fragment.from(schema.node('disclosureTitle')).append(body))
        case 'card': {
          if (wrap && !empty) return schema.node(kind, null, body)
          return schema.node(kind, null, [schema.node('heading', { level: 3 }), paragraph])
        }
        case 'segment':
        case 'callout': return schema.node(kind, null, body)
        case 'table': return createTable(schema, 3, 3, true)
        case 'taskList': return schema.node(kind, null, schema.node('taskItem', null, paragraph))
        default: return schema.node(kind)
      }
    }
    const node = create()
    tr.replaceWith(start, end, node)
    tr.setSelection(TextSelection.near(tr.doc.resolve(start + (node.isAtom ? 0 : 1))))
    closeHistory(tr).scrollIntoView()
    return true
  })
}

// Copy the query into an independent sibling in the same column or container.
export function insertFollowingList(editor: Editor) {
  const { selection, schema, tr } = editor.state
  if (!editor.isEditable || !(selection instanceof NodeSelection) || selection.node.type.name !== 'contentPreview') return false
  const { schemaKey, filters, order, skip } = contentPreviewSchema.parse(selection.node.attrs)
  if (skip >= MAX_FEED_OFFSET) return false
  const pos = selection.to
  const list = schema.node('contentList', {
    id: crypto.randomUUID(), schemaKey, filters, order, skip: skip + 1, limit: 4, navigation: 'none'
  })
  tr.insert(pos, list)
  tr.setSelection(NodeSelection.create(tr.doc, pos))
  editor.view.dispatch(closeHistory(tr).scrollIntoView())
  return true
}

export function compositionPath(editor: Editor) {
  const { selection } = editor.state
  const { $from, $to } = selection
  const path: (typeof propertyItems[number] & { node: DocumentNode, pos: number })[] = []
  function add(node: DocumentNode, pos: number) {
    const item = propertyItems.find(item => item.kind === node.type.name)
    if (item) path.push({ ...item, node, pos })
  }
  for (let depth = 1; depth <= $from.sharedDepth($to.pos); depth++) {
    add($from.node(depth), $from.before(depth))
  }
  if (selection instanceof NodeSelection) add(selection.node, selection.from)
  return path
}

export function resizeColumns(editor: Editor, count: number) {
  const current = compositionPath(editor).at(-1)
  if (current?.kind !== 'columns' || !columnCounts.some(value => count === value)) return
  const { node, pos } = current
  if (node.childCount === count) return
  const { schema, tr, selection } = editor.state
  const columns = [...node.children]
  while (columns.length < count) columns.push(schema.node('column', null, schema.node('paragraph')))
  // Collapse in reading order. Drop only untouched, empty placeholder paragraphs.
  const overflow = columns.splice(count)
  const last = columns[count - 1]!
  const blocks = [last, ...overflow].flatMap((column) => {
    const only = column.childCount === 1 ? column.firstChild : null
    if (only?.type.name === 'paragraph' && !only.content.size) return []
    return column.children
  })
  if (blocks.length) columns[count - 1] = last.copy(Fragment.fromArray(blocks))
  const narrow = node.attrs.narrow === null ? null : Math.min(node.attrs.narrow, count)
  const replacement = schema.node('columns', { ...node.attrs, narrow }, columns)
  tr.replaceWith(pos, pos + node.nodeSize, replacement)
  const caret = Math.max(pos + 1, Math.min(selection.from, pos + replacement.nodeSize - 1))
  tr.setSelection(selection instanceof NodeSelection && selection.from === pos
    ? NodeSelection.create(tr.doc, pos)
    : TextSelection.near(tr.doc.resolve(caret), -1))
  editor.view.dispatch(closeHistory(tr).scrollIntoView())
}

type CompositionAction = 'unwrap' | 'exit' | 'swap'
  | { appearance: BoxAppearance }
  | { href: string | null }
  | { tone: ReturnType<typeof calloutTone> }
  | { ratio: ReturnType<typeof columnRatio> }
  | { narrow: number | null }

export function changeComposition(editor: Editor, action: CompositionAction) {
  const current = compositionPath(editor).at(-1)
  if (!current) return false
  const { node, pos, kind } = current
  if (isFeedBlock(kind) && action !== 'exit') return false
  const { tr, schema, selection } = editor.state
  const end = pos + node.nodeSize
  if (typeof action === 'object') {
    if ('href' in action && (kind !== 'card' || (action.href && !isSafePageUrl(action.href)))) return false
    tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...action })
    tr.setSelection(selection instanceof NodeSelection ? NodeSelection.create(tr.doc, selection.from) : selection.map(tr.doc, tr.mapping))
  } else if (action === 'exit') {
    if (tr.doc.nodeAt(end)?.type.name !== 'paragraph') tr.insert(end, schema.node('paragraph'))
    tr.setSelection(TextSelection.create(tr.doc, end + 1))
  } else {
    let content = node.content
    let caret = pos
    if (action === 'swap') {
      if (kind !== 'columns' || node.childCount !== 2) return false
      const left = node.child(0)
      const right = node.child(1)
      content = Fragment.from(node.copy(Fragment.fromArray([right, left])))
      if (selection.from > pos) caret = selection.from + (selection.from <= pos + left.nodeSize ? right.nodeSize : -left.nodeSize)
    } else if (kind === 'columns') {
      content = Fragment.fromArray(node.children.flatMap(column => column.children))
    } else if (kind === 'card' && node.lastChild?.type.name === 'cardActions') {
      content = content.replaceChild(node.childCount - 1, schema.node('paragraph', null, node.lastChild.content))
    } else if (kind === 'disclosure') {
      const title = node.child(0)
      content = content.replaceChild(0, schema.node('paragraph', null, title.content))
    }
    tr.replaceWith(pos, end, content)
    tr.setSelection(TextSelection.near(tr.doc.resolve(caret)))
  }
  if (typeof action === 'string' || !('appearance' in action)) closeHistory(tr)
  editor.view.dispatch(tr.scrollIntoView())
  if (typeof action === 'string') editor.view.focus()
  return true
}
