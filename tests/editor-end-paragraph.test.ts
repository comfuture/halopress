// @vitest-environment happy-dom
import { Editor } from '@tiptap/core'
import { afterEach, describe, expect, it } from 'vitest'
import { createPageProfile, createRichTextProfile } from '../app/editor/profiles'
import { continueAtEnd, EndParagraph } from '../app/editor/endParagraph'
import { changeComposition, compositionPath } from '../app/editor/composition'

const paragraph = { type: 'paragraph', content: [{ type: 'text', text: 'Last line' }] }
const list = { type: 'contentList', attrs: { id: 'stories', schemaKey: 'article' } }
let editor: Editor
afterEach(() => editor?.destroy())

describe('continuing after the last block', () => {
  it.each([createPageProfile, createRichTextProfile])('creates a single undoable paragraph only on demand', (profile) => {
    editor = new Editor({
      extensions: [...profile().readOnlyExtensions, EndParagraph],
      content: { type: 'doc', content: [paragraph] }
    })
    editor.view.dispatch(editor.state.tr)
    const original = editor.getJSON()
    expect(editor.state.doc.childCount).toBe(1)
    continueAtEnd(editor.view)
    continueAtEnd(editor.view)
    expect(editor.state.doc.childCount).toBe(2)
    expect(editor.state.selection.from).toBe(editor.state.doc.content.size - 1)
    editor.commands.undo()
    expect(editor.getJSON()).toEqual(original)
    editor.setEditable(false)
    expect(continueAtEnd(editor.view)).toBe(false)
    expect(editor.getJSON()).toEqual(original)
  })

  it('keeps a list selected while changing properties and exits into a new paragraph', () => {
    editor = new Editor({
      extensions: [...createPageProfile().readOnlyExtensions, EndParagraph],
      content: { type: 'doc', content: [list] }
    })
    editor.commands.setNodeSelection(0)
    expect(compositionPath(editor).at(-1)?.kind).toBe('contentList')
    expect(changeComposition(editor, 'unwrap')).toBe(false)
    editor.commands.updateAttributes('contentList', { heading: 'Latest' })
    expect(compositionPath(editor).at(-1)?.node.attrs.heading).toBe('Latest')
    expect(changeComposition(editor, 'exit')).toBe(true)
    editor.commands.insertContent('After')
    expect(editor.state.doc.lastChild?.textContent).toBe('After')
    expect(editor.state.doc.firstChild?.attrs.id).toBe('stories')
  })
})
