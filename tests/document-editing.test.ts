// @vitest-environment happy-dom
import { Editor } from '@tiptap/core'
import { describe, expect, it } from 'vitest'
import { createPageProfile, createRichTextProfile } from '../app/editor/profiles'
import { normalizeAuthoredDocument } from '../shared/authored-document'
import { createStandalonePageRendering } from '../server/utils/standalone-document-renderer'
import { renderArticle } from '../server/site/document'

const origin = 'https://example.org'

describe('authored documents', () => {
  it.each([createPageProfile, createRichTextProfile])('round trips table cells and formatting into the reader', (profile) => {
    const editor = new Editor({ extensions: profile().readOnlyExtensions })
    try {
      editor.chain().insertTable({ rows: 2, cols: 2, withHeaderRow: true }).toggleBold().insertContent('Name').run()
      editor.commands.goToNextCell()
      editor.commands.insertContent('Price')
      editor.commands.addRowAfter()
      const json = editor.getJSON()
      const preview = normalizeAuthoredDocument(json)
      expect(preview.content[0]).toMatchObject({ type: 'table', content: expect.any(Array) })
      const registry = { fields: [{ fieldId: 'body', key: 'body', kind: 'richtext' }] }
      for (const html of [createStandalonePageRendering(json, { origin }).html, renderArticle({ body: json }, registry, { origin }, 'Details')]) {
        const doc = new DOMParser().parseFromString(html, 'text/html')
        expect(doc.querySelectorAll('tr')).toHaveLength(3)
        expect(doc.querySelector('th strong')?.textContent).toBe('Name')
        expect(doc.querySelectorAll('th')[1]?.textContent).toBe('Price')
      }
    } finally {
      editor.destroy()
    }
  })

  it('rejects malformed table structure without hiding valid adjacent content', () => {
    const json = { type: 'doc', content: [
      { type: 'table', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Orphan' }] }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'Next paragraph' }] }
    ] }
    const html = createStandalonePageRendering(json, { origin }).html
    const doc = new DOMParser().parseFromString(html, 'text/html')
    expect(doc.querySelector('table')).toBeNull()
    expect(doc.querySelector('[role=status]')).toBeTruthy()
    expect(doc.body.textContent).toContain('Next paragraph')
    expect(normalizeAuthoredDocument(json).content.map(node => node.type)).toEqual(['fallback', 'paragraph'])
  })

  it('publishes read-only checklists and escapes authored markup', () => {
    const editor = new Editor({ extensions: createPageProfile().readOnlyExtensions })
    try {
      editor.commands.toggleTaskList()
      editor.commands.insertContent({ type: 'text', text: '<script>bad()</script>' })
      editor.commands.updateAttributes('taskItem', { checked: true })
      const json = editor.getJSON()
      const html = createStandalonePageRendering(json, { origin }).html
      const doc = new DOMParser().parseFromString(html, 'text/html')
      expect(doc.querySelector('li input:checked:disabled')).toBeTruthy()
      expect(doc.querySelector('script')).toBeNull()
      expect(doc.querySelector('li')?.textContent).toContain('<script>bad()</script>')
      expect(normalizeAuthoredDocument(json).content[0]).toMatchObject({ type: 'taskList', content: [{ type: 'taskItem', checked: true }] })
    } finally {
      editor.destroy()
    }
  })
})
