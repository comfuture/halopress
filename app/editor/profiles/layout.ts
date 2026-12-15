import { Node, type JSONContent, type NodeViewRenderer } from '@tiptap/core'
import { Plugin } from '@tiptap/pm/state'
import { ulid } from 'ulid'
import {
  layoutDocumentSchema, layoutDocumentVersion, layoutElementTypes, layoutElementSchema, layoutIntroSchema, layoutSiblings, canGroupLayoutType,
  type LayoutDocument, type LayoutParent, type LayoutElement, type LayoutElementType, type LayoutIntro
} from '../../../shared/site-layout'
import { createEditorProfile } from './merge'

const names = {
  'site-logo': 'haloLogo', 'site-title': 'haloSiteTitle', 'page-content': 'haloPageContent',
  'page-list': 'haloPageList', 'table-of-contents': 'haloTOC', menu: 'haloMenuBar',
  spacer: 'haloSpacer', grouper: 'haloGrouper', columns: 'haloColumns',
  copyright: 'haloCopyright', search: 'haloSearch',
  image: 'image', divider: 'divider', paragraph: 'paragraph', heading: 'heading'
} satisfies Record<LayoutElementType, string>

export function layoutType(name: string) {
  return layoutElementTypes.find(type => names[type] === name)
}

function toNode(element: LayoutElement | LayoutIntro): JSONContent {
  const { text, intro, ...settings } = element.props as Record<string, unknown>
  const node: JSONContent = {
    type: names[element.type],
    attrs: { elementId: 'id' in element ? element.id : null, settings }
  }
  if (Array.isArray(intro)) node.content = intro.map(toNode)
  if (typeof text === 'string' && text) node.content = [{ type: 'text', text }]
  return node
}

export function layoutToEditor(document: LayoutDocument): JSONContent {
  return { type: 'doc', content: document.grid.regions.map(region => ({
    type: 'haloRegion', attrs: { regionId: region.id },
    content: layoutSiblings(document.elements, region.id).map(element => {
      const node = toNode(element)
      const children = (column: number) => layoutSiblings(document.elements, region.id, { id: element.id, column }).map(toNode)
      if (element.type === 'grouper') node.content = children(0)
      if (element.type === 'columns') {
        node.content = Array.from({ length: element.props.count }, (_, column) => ({
          type: 'haloColumn', attrs: { owner: element.id, column }, content: children(column)
        }))
      }
      return node
    })
  })) }
}

function blockData(node: JSONContent) {
  const type = layoutType(node.type || '')
  const props = { ...node.attrs?.settings }
  if (type === 'paragraph' || type === 'heading') {
    props.text = node.content?.map(child => child.text).join('') ?? ''
  }
  if (type === 'heading') props.level ??= 2
  return { type, props }
}

export function editorToLayout(json: JSONContent, source: LayoutDocument, allowSplit = false) {
  if (json.type !== 'doc' || json.content?.length !== source.grid.regions.length) throw new Error('Keep all Layout regions.')
  const elements: LayoutElement[] = []
  json.content.forEach((region, index) => {
    const regionId = source.grid.regions[index]!.id
    if (region.type !== 'haloRegion' || region.attrs?.regionId !== regionId) throw new Error('Keep the original region order.')
    function readBlock(block: JSONContent, order: number, parent?: LayoutParent) {
      const { type, props } = blockData(block)
      if ((type === 'page-list' || type === 'table-of-contents') && block.content?.length) {
        props.intro = block.content.map(child => layoutIntroSchema.parse(blockData(child)))
      }
      const id = block.attrs?.elementId || (allowSplit ? ulid() : undefined)
      elements.push(layoutElementSchema.parse({ id, type, props, region: regionId, order, ...(parent && { parent }) }))
      if (type === 'grouper') block.content?.forEach((child, index) => readBlock(child, index, { id, column: 0 }))
      if (type === 'columns') {
        if (block.content?.length !== props.count) throw new Error('Use Properties to resize columns.')
        block.content?.forEach((lane, column) => {
          if (lane.type !== 'haloColumn' || lane.attrs?.owner !== id || lane.attrs?.column !== column) throw new Error('Keep the original column order.')
          lane.content?.forEach((child, index) => readBlock(child, index, { id, column }))
        })
      }
    }
    region.content?.forEach((block, order) => readBlock(block, order))
  })
  const body = source.elements.find(element => element.type === 'page-content')!
  if (!elements.some(element => element.type === 'page-content' && element.id === body.id)) {
    throw new Error('The Page body is required.')
  }
  return layoutDocumentSchema.parse({ ...source, version: layoutDocumentVersion(elements, source.version), elements })
}

const blockAttributes = () => ({
  elementId: { default: null, keepOnSplit: false, rendered: false },
  settings: { default: {}, keepOnSplit: false, rendered: false }
})

const HaloPlaceholder = Node.create({
  name: 'haloPlaceholder', group: 'layoutBlock', atom: true, isolating: true,
  addAttributes: blockAttributes,
  renderHTML: ({ node }) => ['div', { 'data-element': node.attrs.elementId }]
})

export function createLayoutProfile(options: {
  source: () => LayoutDocument
  view?: NodeViewRenderer
  onReject?: (message: string) => void
}) {
  const view = options.view
  const doc = Node.create({
    name: 'doc', topNode: true, content: 'haloRegion+',
    addProseMirrorPlugins() {
      return [new Plugin({
        filterTransaction(tr) {
          if (!tr.docChanged) return true
          try {
            const json = tr.doc.toJSON() as JSONContent
            editorToLayout(json, options.source(), true)
            return true
          } catch (error) {
            options.onReject?.(error instanceof Error && error.name !== 'ZodError' ? error.message : 'Check the block position and text length.')
            return false
          }
        },
        // Split and plain-text paste create new blocks without persistent IDs.
        appendTransaction(transactions, _, state) {
          if (!transactions.some(tr => tr.docChanged)) return
          const tr = state.tr
          state.doc.descendants((node, pos, parent) => {
            if (node.type.name === 'haloRegion' || node.type.name === 'haloColumn') return true
            if (!parent || !['haloRegion', 'haloColumn', 'haloGrouper'].includes(parent.type.name)) return false
            if (!node.attrs.elementId) tr.setNodeMarkup(pos, undefined, { ...node.attrs, elementId: ulid() })
            return node.type.name === 'haloColumns' || node.type.name === 'haloGrouper'
          })
          return tr.docChanged ? tr : undefined
        }
      })]
    }
  })
  const region = Node.create({
    name: 'haloRegion', content: 'layoutBlock*', isolating: true, selectable: false,
    addAttributes: () => ({ regionId: { default: null } }),
    renderHTML: ({ node }) => ['section', { 'data-region': node.attrs.regionId }, 0],
    ...(view ? { addNodeView: () => view } : {})
  })
  const column = Node.create({
    name: 'haloColumn', content: 'layoutLeaf*', isolating: true, selectable: false,
    addAttributes: () => ({ owner: { default: null }, column: { default: 0 } }),
    renderHTML: () => ['div', { class: 'halo-column' }, 0],
    ...(view ? { addNodeView: () => view } : {})
  })
  const text = Node.create({ name: 'text', group: 'inline' })
  const copy = (name: 'paragraph' | 'heading') => Node.create({
    name, group: 'layoutBlock layoutCopy layoutLeaf', content: 'text*', marks: '',
    addAttributes: blockAttributes,
    parseHTML: () => name === 'paragraph' ? [{ tag: 'p' }] : [{ tag: 'h2' }, { tag: 'h3' }, { tag: 'h4' }],
    renderHTML: ({ node }) => [name === 'paragraph' ? 'p' : 'h' + (node.attrs.settings.level ?? 2),
      { 'data-element': node.attrs.elementId, 'data-link': node.attrs.settings.href ? '' : undefined }, 0]
  })
  const blocks = layoutElementTypes.filter(type => type !== 'heading' && type !== 'paragraph').map((type) => {
    const content = ({
      columns: 'haloColumn{2,6}',
      grouper: 'layoutLeaf*',
      'page-list': 'layoutCopy{0,4}',
      'table-of-contents': 'layoutCopy{0,4}'
    } as Partial<Record<LayoutElementType, string>>)[type] ?? ''
    return HaloPlaceholder.extend({
      name: names[type],
      group: type === 'image' ? 'layoutBlock layoutCopy layoutLeaf' : canGroupLayoutType(type) ? 'layoutBlock layoutLeaf' : 'layoutBlock',
      atom: !content,
      content,
      renderHTML: ({ node }) => content
        ? ['div', { 'data-element': node.attrs.elementId }, 0]
        : ['div', { 'data-element': node.attrs.elementId }],
      ...(view ? { addNodeView: () => view } : {})
    })
  })
  const extensions = [doc, region, column, text, copy('paragraph'), copy('heading'), ...blocks]
    .map(extension => ({ key: extension.name, create: () => extension.configure({}) }))
  return createEditorProfile({
    name: 'layout', extensions, readOnlyExtensions: extensions,
    handlers: [], toolbarGroups: [], suggestionGroups: [], quickMenuGroups: [], pluginKeys: []
  })
}
