// @vitest-environment happy-dom
import { Editor } from '@tiptap/core'
import { afterEach, describe, expect, it } from 'vitest'
import {
  createLayoutDocumentFromPreset, layoutPresetKeys, type LayoutDocument,
  deleteLayoutElement, duplicateLayoutElement, insertLayoutElement, layoutDocumentSchema,
  layoutSiblings, moveLayoutElement, resizeLayoutColumns, layoutAssetIds
} from '../shared/site-layout'
import { createLayoutProfile, editorToLayout, layoutToEditor } from '../app/editor/profiles/layout'

let editor: Editor
function open(document: LayoutDocument) {
  const { extensions } = createLayoutProfile({ source: () => document })
  editor = new Editor({ extensions, content: layoutToEditor(document) })
  return () => editorToLayout(editor.getJSON(), document)
}
afterEach(() => editor?.destroy())

describe('Layout canvas', () => {
  it.each(layoutPresetKeys)('round trips the %s preset without a dirty document', (preset) => {
    const source = createLayoutDocumentFromPreset(preset, 'canvas', 'Demo')
    expect(open(source)()).toEqual(source)
  })

  it('preserves blocks and their identities across column resizing, splitting and ungrouping', () => {
    const source = createLayoutDocumentFromPreset('blank', 'columns', 'Columns')
    let doc = insertLayoutElement(source, {
      id: 'lanes', type: 'columns', region: 'content', order: 1, props: { count: 3, narrow: 3, ratio: 'even' }
    })
    for (const column of [0, 1, 2]) {
      doc = insertLayoutElement(doc, {
        id: 'line-' + column, type: 'paragraph', parent: { id: 'lanes', column }, region: 'content', order: 0,
        props: { text: 'Line ' + column }
      })
    }
    const read = open(doc)
    expect(read()).toEqual(doc)
    editor.state.doc.descendants((node, pos) => {
      if (node.attrs.elementId === 'line-2') editor.commands.setTextSelection(pos + 7)
    })
    editor.commands.splitBlock()
    editor.commands.insertContent('Again')
    const changed = read()
    const after = resizeLayoutColumns(changed, 'lanes', 2)
    const last = layoutSiblings(after.elements, 'content', { id: 'lanes', column: 1 })
    expect(last.map(item => item.type === 'paragraph' && item.props.text)).toEqual(['Line 1', 'Line 2', 'Again'])
    expect(after.elements.find(item => item.id === 'lanes')?.props).toMatchObject({ count: 2, narrow: 2 })
    const flat = deleteLayoutElement(after, 'lanes')
    expect(flat.elements.map(item => item.id)).toEqual(['page-content', 'line-0', 'line-1', 'line-2', last[2]!.id])
    expect(flat.elements.every(item => !item.parent)).toBe(true)
  })

  it('moves and duplicates whole groups, tracks images and rejects unsafe containment', () => {
    const source = createLayoutDocumentFromPreset('header-footer', 'canvas', 'Demo')
    const group = insertLayoutElement(source, {
      id: 'brand', type: 'grouper', region: 'header', order: 0, props: { direction: 'row', align: 'center', gap: 0 }
    })
    const parent = { id: 'brand', column: 0 }
    const logo = source.elements.find(item => item.type === 'site-logo')!
    const nested = moveLayoutElement(group, logo.id, 'header', 0, parent)
    const doc = insertLayoutElement(nested, {
      type: 'image', id: 'photo', region: 'header', parent, order: 1, props: { alt: 'Mark', assetId: 'mark' }
    })
    expect(open(doc)()).toEqual(doc)
    expect(layoutAssetIds(doc)).toEqual(['mark'])
    const duplicate = duplicateLayoutElement(doc, 'brand', 'copy')
    const moved = moveLayoutElement(duplicate, 'copy', 'footer', 0)
    const children = layoutSiblings(moved.elements, 'footer', { id: 'copy', column: 0 })
    expect(children.map(item => item.type)).toEqual(['site-logo', 'image'])
    expect(children.every(item => !doc.elements.some(original => original.id === item.id))).toBe(true)
    expect(() => moveLayoutElement(moved, 'copy', 'content', 0)).toThrow()
    expect(() => moveLayoutElement(moved, 'brand', 'header', 0, parent)).toThrow()
    expect(() => moveLayoutElement(moved, 'photo', 'header', 0, { ...parent, column: 1 })).toThrow()
    expect(() => moveLayoutElement(moved, 'photo', 'header', 0, { id: 'unknown', column: 0 })).toThrow()
    const invalid = structuredClone(doc)
    invalid.elements.find(item => item.type === 'page-content')!.parent = parent
    expect(layoutDocumentSchema.safeParse(invalid).success).toBe(false)
    expect(editor.schema.nodes.haloColumn!.contentMatch.matchType(editor.schema.nodes.haloPageContent!)).toBeNull()
    expect(editor.schema.nodes.haloGrouper!.contentMatch.matchType(editor.schema.nodes.haloColumns!)).toBeNull()
  })

  it('keeps the original body and region structure during deletion or paste', () => {
    const source = createLayoutDocumentFromPreset('blank', 'canvas', 'Demo')
    const read = open(source)
    editor.commands.setNodeSelection(1)
    editor.commands.deleteSelection()
    expect(read()).toEqual(source)
    editor.commands.insertContentAt(1, { type: 'haloPageContent', attrs: { elementId: 'second' } })
    expect(read()).toEqual(source)
    expect(editor.schema.nodes.haloRegion!.validContent(editor.state.doc.content)).toBe(false)
  })

  it('supports text splitting, keeps links, and allows only copy in list introductions', () => {
    const source = createLayoutDocumentFromPreset('header-left-right-sidebars', 'canvas', 'Demo')
    source.version = 2
    source.elements.push({ type: 'paragraph', id: 'first', region: 'content', order: 1, props: { text: 'Hello', href: '/about' } })
    const list = source.elements.find(item => item.type === 'page-list')!
    if (list.type !== 'page-list') throw new Error()
    list.props.intro = [{ type: 'heading', props: { level: 3, text: 'Read more' } }]
    const read = open(source)
    expect(read().elements).toContainEqual(list)
    const menu = editor.schema.nodes.haloMenuBar!.create()
    expect(editor.schema.nodes.haloTOC!.contentMatch.matchType(menu.type)).toBeNull()
    let pos = 0
    editor.state.doc.descendants((node, start) => {
      if (node.attrs.elementId === 'first') pos = start
    })
    editor.commands.setTextSelection(pos + 6)
    editor.commands.splitBlock()
    editor.commands.insertContent('Second')
    const lines = read().elements.filter(item => item.type === 'paragraph')
    expect(lines).toHaveLength(2)
    expect(lines[0]).toMatchObject({ id: 'first', props: { text: 'Hello', href: '/about' } })
    expect(lines[1]?.id).not.toBe('first')
    expect(lines[1]?.props).toEqual({ text: 'Second' })
  })
})
