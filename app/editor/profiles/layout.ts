import { Node, type JSONContent, type NodeViewRenderer } from '@tiptap/core'
import { Plugin } from '@tiptap/pm/state'
import { ulid } from 'ulid'
import {
  layoutDocumentSchema, layoutDocumentVersion, layoutElementTypes, layoutElementSchema, layoutIntroSchema,
  type LayoutDocument, type LayoutElement, type LayoutElementType, type LayoutIntro
} from '../../../shared/site-layout'
import { createEditorProfile } from './merge'

const names = {
  'site-logo': 'haloLogo', 'site-title': 'haloSiteTitle', 'page-content': 'haloPageContent',
  'page-list': 'haloPageList', 'table-of-contents': 'haloTOC', menu: 'haloMenuBar',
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
    content: document.elements.filter(element => element.region === region.id)
      .sort((a, b) => a.order - b.order).map(toNode)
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

export function editorToLayout(json: JSONContent, source: LayoutDocument) {
  if (json.type !== 'doc' || json.content?.length !== source.grid.regions.length) throw new Error('Keep all Layout regions.')
  const elements: LayoutElement[] = []
  json.content.forEach((region, index) => {
    const regionId = source.grid.regions[index]!.id
    if (region.type !== 'haloRegion' || region.attrs?.regionId !== regionId) throw new Error('Keep the original region order.')
    region.content?.forEach((block, order) => {
      const { type, props } = blockData(block)
      if ((type === 'page-list' || type === 'table-of-contents') && block.content?.length) {
        props.intro = block.content.map(child => layoutIntroSchema.parse(blockData(child)))
      }
      elements.push(layoutElementSchema.parse({ id: block.attrs?.elementId, type, props, region: regionId, order }))
    })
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
            for (const region of json.content ?? []) {
              for (const child of region.content ?? []) {
                child.attrs = { ...child.attrs, elementId: child.attrs?.elementId || ulid() }
              }
            }
            editorToLayout(json, options.source())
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
            if (parent?.type.name !== 'haloRegion') return
            if (!node.attrs.elementId) tr.setNodeMarkup(pos, undefined, { ...node.attrs, elementId: ulid() })
            return false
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
  const text = Node.create({ name: 'text', group: 'inline' })
  const copy = (name: 'paragraph' | 'heading') => Node.create({
    name, group: 'layoutBlock layoutCopy', content: 'text*', marks: '',
    addAttributes: blockAttributes,
    parseHTML: () => name === 'paragraph' ? [{ tag: 'p' }] : [{ tag: 'h2' }, { tag: 'h3' }, { tag: 'h4' }],
    renderHTML: ({ node }) => [name === 'paragraph' ? 'p' : 'h' + (node.attrs.settings.level ?? 2),
      { 'data-element': node.attrs.elementId, 'data-link': node.attrs.settings.href ? '' : undefined }, 0]
  })
  const blocks = layoutElementTypes.filter(type => type !== 'heading' && type !== 'paragraph').map((type) => {
    const container = type === 'page-list' || type === 'table-of-contents'
    return HaloPlaceholder.extend({
      name: names[type],
      group: type === 'image' ? 'layoutBlock layoutCopy' : 'layoutBlock',
      atom: !container,
      content: container ? 'layoutCopy{0,4}' : '',
      renderHTML: ({ node }) => container
        ? ['div', { 'data-element': node.attrs.elementId }, 0]
        : ['div', { 'data-element': node.attrs.elementId }],
      ...(view ? { addNodeView: () => view } : {})
    })
  })
  const extensions = [doc, region, text, copy('paragraph'), copy('heading'), ...blocks]
    .map(extension => ({ key: extension.name, create: () => extension.configure({}) }))
  return createEditorProfile({
    name: 'layout', extensions, readOnlyExtensions: extensions,
    handlers: [], toolbarGroups: [], suggestionGroups: [], quickMenuGroups: [], pluginKeys: []
  })
}
