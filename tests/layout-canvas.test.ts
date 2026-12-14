// @vitest-environment happy-dom
import { Editor } from '@tiptap/core'
import { afterEach, describe, expect, it } from 'vitest'
import { createLayoutDocumentFromPreset, layoutPresetKeys, type LayoutDocument } from '../shared/site-layout'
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
