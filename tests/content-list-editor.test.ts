// @vitest-environment happy-dom
import { closeHistory } from '@tiptap/pm/history'
import { Editor } from '@tiptap/core'
import { afterEach, describe, expect, it } from 'vitest'
import { insertComposition } from '../app/editor/composition'
import { createPageProfile, createRichTextProfile } from '../app/editor/profiles'
import { contentLists } from '../shared/content-list'
import { normalizePageContent } from '../server/cms/page-content'

let editor: Editor
afterEach(() => editor?.destroy())

describe('Page-only Content List editing', () => {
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
