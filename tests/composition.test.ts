// @vitest-environment happy-dom
import { Editor } from '@tiptap/core'
import { afterEach, describe, expect, it } from 'vitest'
import { changeComposition, insertComposition, resizeColumns } from '../app/editor/composition'
import { createPageProfile, createRichTextProfile } from '../app/editor/profiles'
import { normalizePageContent } from '../server/cms/page-content'
import { renderArticle } from '../server/site/document'
import { createStandalonePageRendering } from '../server/utils/standalone-document-renderer'
import { normalizeAuthoredDocument } from '../shared/authored-document'

const origin = 'https://example.org'
let editor: Editor
afterEach(() => editor?.destroy())

describe('inline composition', () => {
  it.each([createRichTextProfile, createPageProfile])('keeps authored text and marks when reducing, undoing and unwrapping columns', (profile) => {
    editor = new Editor({ extensions: profile().readOnlyExtensions })
    editor.chain().toggleBold().insertContent('First').selectAll().run()
    insertComposition(editor, 'columns').run()
    resizeColumns(editor, 3)
    for (const text of ['Second', 'Third']) {
      const columns = editor.state.doc.firstChild!
      const index = text === 'Second' ? 1 : 2
      editor.commands.insertContentAt(columns.content.cutByIndex(0, index).size + 3, text)
    }
    changeComposition(editor, { narrow: 2 })
    const original = editor.getJSON()
    resizeColumns(editor, 2)
    const reduced = editor.state.doc.firstChild!
    expect(reduced.childCount).toBe(2)
    expect(reduced.child(1).children.map(node => node.textContent)).toEqual(['Second', 'Third'])
    editor.commands.undo()
    expect(editor.getJSON()).toEqual(original)
    changeComposition(editor, 'unwrap')
    expect(editor.state.doc.children.map(node => node.textContent).filter(Boolean)).toEqual(['First', 'Second', 'Third'])
    expect(editor.getHTML()).toContain('<strong>First</strong>')
  })

  it('preserves a sentence at the caret and edits a disclosure with normal typing and Enter', () => {
    editor = new Editor({ extensions: createPageProfile().readOnlyExtensions })
    editor.chain().insertContent('Before').setTextSelection(3).run()
    insertComposition(editor, 'disclosure').run()
    editor.commands.insertContent('Question')
    editor.view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    editor.chain().toggleItalic().insertContent('Answer').run()
    const json = normalizePageContent(editor.getJSON(), { mode: 'publish' })
    const doc = new DOMParser().parseFromString(createStandalonePageRendering(json, { origin }).html, 'text/html')
    expect(doc.querySelector('p')?.textContent).toBe('Before')
    expect(doc.querySelector('details:not([open]) > summary')?.textContent).toBe('Question')
    expect(doc.querySelector('details p em')?.textContent).toBe('Answer')
    changeComposition(editor, 'unwrap')
    expect(editor.getText()).toContain('Question\n\nAnswer')
  })

  it('delivers responsive columns and nested formatted content to both public readers', () => {
    editor = new Editor({ extensions: createRichTextProfile().readOnlyExtensions })
    insertComposition(editor, 'columns').run()
    resizeColumns(editor, 4)
    changeComposition(editor, { narrow: 2 })
    insertComposition(editor, 'callout').run()
    editor.chain().toggleBold().insertContent('Bring water').run()
    changeComposition(editor, { tone: 'tip' })
    const json = editor.getJSON()
    const registry = { fields: [{ fieldId: 'body', key: 'body', kind: 'richtext' }] }
    for (const html of [createStandalonePageRendering(json, { origin }).html, renderArticle({ body: json }, registry, { origin }, 'Details')]) {
      const doc = new DOMParser().parseFromString(html, 'text/html')
      const columns = doc.querySelector('[data-narrow="2"]')
      expect(columns?.children).toHaveLength(4)
      expect(columns?.querySelector('aside[data-tone="tip"] strong')?.textContent).toBe('Bring water')
    }
    expect(normalizeAuthoredDocument(json).content[0]).toMatchObject({ type: 'columns', narrow: 2 })
  })

  it('keeps a loaded layout clean on focus and only changes the target column on drop', () => {
    const column = (text: string) => ({
      type: 'column', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }]
    })
    editor = new Editor({
      extensions: createPageProfile().readOnlyExtensions,
      content: { type: 'doc', content: [{ type: 'columns', content: [column('Left'), column('Right')] }] }
    })
    const original = editor.getJSON()
    editor.commands.setTextSelection(3)
    expect(editor.getJSON()).toEqual(original)
    const secondColumn = editor.state.doc.firstChild!.child(0).nodeSize + 2
    insertComposition(editor, 'callout', secondColumn).run()
    editor.commands.insertContent('Note')
    const columns = editor.state.doc.firstChild!
    expect(columns.child(0).textContent).toBe('Left')
    expect(columns.child(1).children.map(node => node.textContent)).toEqual(['Note', 'Right'])
  })

  it('prevents invalid column nesting and unfinished image publication', () => {
    const column = { type: 'column', content: [{ type: 'imageUpload' }] }
    const invalid = { type: 'doc', content: [{ type: 'columns', content: [column] }] }
    expect(() => normalizePageContent(invalid)).toThrow()
    expect(normalizeAuthoredDocument(invalid).content[0]?.type).toBe('fallback')
    expect(createStandalonePageRendering(invalid, { origin }).html).not.toContain('halo-columns')
    const draft = { type: 'doc', content: [{ type: 'columns', content: [column, column] }] }
    expect(normalizePageContent(draft)).toEqual(draft)
    expect(() => normalizePageContent(draft, { mode: 'publish' })).toThrow('unfinished image upload')
  })
})
