// @vitest-environment happy-dom
import { closeHistory } from '@tiptap/pm/history'
import { Editor } from '@tiptap/core'
import { afterEach, describe, expect, it } from 'vitest'
import { insertComposition, insertFollowingList } from '../app/editor/composition'
import { createPageProfile, createRichTextProfile } from '../app/editor/profiles'
import { contentLists } from '../shared/content-list'
import { normalizePageContent } from '../server/cms/page-content'

let editor: Editor
afterEach(() => editor?.destroy())

describe('Page-only Content List editing', () => {
  it('creates an independent following list inside the same column, including on undo and redo', () => {
    expect(createRichTextProfile().extensions.map(ext => ext.name)).not.toContain('contentPreview')
    const filters = [{ fieldId: 'desk', values: ['city'] }]
    const preview = { type: 'contentPreview', attrs: { id: 'lead', schemaKey: 'post', skip: 2, order: 'asc', filters } }
    const column = (child: object) => ({ type: 'column', content: [child] })
    editor = new Editor({
      extensions: createPageProfile().readOnlyExtensions,
      content: { type: 'doc', content: [{ type: 'columns', content: [column(preview), column({ type: 'paragraph' })] }] }
    })
    editor.commands.setNodeSelection(2)
    expect(insertFollowingList(editor)).toBe(true)
    const saved = normalizePageContent(editor.getJSON(), { mode: 'publish' })
    expect(contentLists(saved)).toMatchObject([
      { id: 'lead', display: 'preview', skip: 2, limit: 1, navigation: 'none' },
      { skip: 3, order: 'asc', filters, schemaKey: 'post', limit: 4, navigation: 'none' }
    ])
    expect(editor.state.doc.firstChild?.firstChild?.childCount).toBe(2)
    editor.commands.undo()
    expect(contentLists(editor.getJSON())).toHaveLength(1)
    editor.commands.redo()
    expect(editor.getJSON()).toEqual(saved)
  })

  it('inserts a preview through the palette and isolates duplicate IDs across feed types', () => {
    editor = new Editor({ extensions: createPageProfile().readOnlyExtensions })
    insertComposition(editor, 'contentPreview').run()
    const first = contentLists(editor.getJSON())[0]!
    expect(first.display).toBe('preview')
    editor.commands.insertContentAt(1, { type: 'contentList', attrs: { id: first.id, schemaKey: 'article' } })
    const rows = contentLists(editor.getJSON())
    expect(rows).toHaveLength(2)
    expect(rows[1]?.id).not.toBe(first.id)
  })

  it('inserts a Page node and preserves IDs through duplicate, undo, reload and reorder', () => {
    expect(createRichTextProfile().extensions.map(ext => ext.name)).not.toContain('contentList')
    expect(createPageProfile().extensions.map(ext => ext.name)).toContain('contentList')
    editor = new Editor({ extensions: createPageProfile().readOnlyExtensions })
    expect(insertComposition(editor, 'contentList').run()).toBe(true)
    const saved = normalizePageContent(editor.getJSON())
    const [first] = contentLists(saved)
    expect(first?.id).toBeTruthy()
    const copy = editor.getJSON().content![0]!
    editor.view.dispatch(closeHistory(editor.state.tr))
    editor.commands.insertContentAt(1, copy)
    const duplicated = contentLists(editor.getJSON())
    expect(duplicated[0]).toEqual(first)
    expect(duplicated[1]?.id).toBeTruthy()
    expect(duplicated[1]!.id).not.toEqual(first!.id)
    editor.commands.undo()
    expect(contentLists(editor.getJSON())).toEqual([first])
    editor.commands.redo()
    expect(contentLists(editor.getJSON())).toEqual(duplicated)
    const content = editor.getJSON().content!.reverse()
    editor.commands.setContent({ type: 'doc', content })
    expect(contentLists(normalizePageContent(editor.getJSON(), { mode: 'publish' }))).toEqual([...duplicated].reverse())
  })
})
