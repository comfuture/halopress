// @vitest-environment happy-dom
import { Editor } from '@tiptap/core'
import { afterEach, describe, expect, it } from 'vitest'
import { addCardAction, changeComposition, insertComposition, resizeColumns, setCardImage } from '../app/editor/composition'
import { createPageProfile, createRichTextProfile } from '../app/editor/profiles'
import { normalizePageContent } from '../server/cms/page-content'
import { renderArticle } from '../server/site/document'
import { createStandalonePageRendering } from '../server/utils/standalone-document-renderer'
import { boxDefaults } from '../shared/box'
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

  it('edits a card cover independently of its title, description and linked actions', () => {
    editor = new Editor({ extensions: createRichTextProfile().readOnlyExtensions })
    insertComposition(editor, 'card').run()
    editor.commands.insertContent('River walk')
    editor.view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    editor.commands.insertContent('Meet at the bridge')
    expect(addCardAction(editor, 0, 'Open', 'javascript:alert(1)')).toBe(false)
    addCardAction(editor, 0, 'Map', '/map')
    addCardAction(editor, 0, 'Join', '/signup')
    const body = editor.getJSON()
    setCardImage(editor, 0, 'bridge')
    setCardImage(editor, 0, 'river')
    const card = normalizePageContent(editor.getJSON(), { mode: 'publish' })
    const registry = { fields: [{ fieldId: 'body', key: 'body', kind: 'richtext' }] }
    for (const html of [createStandalonePageRendering(card, { origin }).html, renderArticle({ body: card }, registry, { origin }, 'Walks')]) {
      const doc = new DOMParser().parseFromString(html, 'text/html')
      const cover = doc.querySelector('article > img:first-child')!
      expect(cover.getAttribute('src')).toBe(origin + '/assets/river/raw')
      expect(cover.nextElementSibling?.textContent).toBe('River walk')
      expect(cover.nextElementSibling?.nextElementSibling?.textContent).toBe('Meet at the bridge')
      expect(Array.from(cover.parentElement!.querySelectorAll('a'), a => [a.textContent, a.href]))
        .toEqual([['Map', origin + '/map'], ['Join', origin + '/signup']])
    }
    setCardImage(editor, 0, null)
    expect(editor.getJSON()).toEqual(body)
    editor.commands.undo()
    expect(editor.getJSON()).toEqual(card)
    changeComposition(editor, 'unwrap')
    expect(editor.state.doc.firstChild?.type.name).toBe('image')
    expect(editor.getHTML()).toContain('href="/signup"')
  })

  it('keeps the card destination independent of its actions through copy, preview and delivery', () => {
    editor = new Editor({ extensions: createPageProfile().readOnlyExtensions })
    insertComposition(editor, 'card').run()
    editor.commands.insertContent('River & forest')
    addCardAction(editor, 0, 'Map', '/map')
    changeComposition(editor, { href: '/walks' })
    changeComposition(editor, { appearance: { ...boxDefaults.card, background: 'primary', foreground: 'text' } })
    const copy = editor.getHTML()
    editor.commands.setContent(copy)
    const json = editor.getJSON()
    const block = normalizeAuthoredDocument(json).content[0]
    expect(block).toMatchObject({
      link: { href: '/walks', label: 'River & forest' },
      appearance: { background: 'primary', foreground: 'text' }
    })
    const registry = { fields: [{ fieldId: 'body', key: 'body', kind: 'richtext' }] }
    for (const html of [createStandalonePageRendering(json, { origin }).html, renderArticle({ body: json }, registry, { origin }, 'Details')]) {
      const doc = new DOMParser().parseFromString(html, 'text/html')
      const link = doc.querySelector('article > a[aria-label="River & forest"]')
      expect(link?.getAttribute('href')).toBe(origin + '/walks')
      expect(doc.querySelector('article div a')?.getAttribute('href')).toBe(origin + '/map')
      expect(link?.parentElement?.style.getPropertyValue('--box-fill')).toBe('var(--halo-primary)')
    }
    changeComposition(editor, { href: null })
    expect(normalizeAuthoredDocument(editor.getJSON()).content[0]).not.toHaveProperty('link')
    expect(editor.getHTML()).toContain('href="/map"')
  })

  it('ignores unsafe card destinations and forbids links on segments', () => {
    for (const [type, href] of [['card', 'javascript:alert(1)'], ['card', '//other.test'], ['segment', '/map']]) {
      const json = { type: 'doc', content: [{ type, attrs: { href }, content: [{ type: 'paragraph' }] }] }
      expect(normalizeAuthoredDocument(json).content[0]).not.toHaveProperty('link')
      expect(createStandalonePageRendering(json, { origin }).html).not.toContain('href=')
    }
  })

  it('styles nested boxes independently and unwraps only the selected container', () => {
    editor = new Editor({ extensions: createPageProfile().readOnlyExtensions })
    insertComposition(editor, 'segment').run()
    changeComposition(editor, { appearance: { ...boxDefaults.segment, padding: 12, background: '#dcefe7' } })
    insertComposition(editor, 'card').run()
    editor.chain().toggleBold().insertContent('Inside').run()
    const json = normalizePageContent(editor.getJSON(), { mode: 'publish' })
    const html = createStandalonePageRendering(json, { origin }).html
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const outer = doc.querySelector('segment')!
    expect(outer.style.padding).toBe('12px')
    expect(outer.style.getPropertyValue('--box-fill')).toBe('#dcefe7')
    expect(outer.querySelector('article strong')?.textContent).toBe('Inside')
    changeComposition(editor, 'unwrap')
    expect(editor.getHTML()).not.toContain('<article')
    expect(editor.getHTML()).toContain('<strong>Inside</strong>')
    expect(editor.state.doc.firstChild?.type.name).toBe('segment')
  })

  it('never treats stored colors or dimensions as CSS instructions', () => {
    const appearance = { padding: -1, borderWidth: 500, radius: '0;position:fixed', background: 'url(https://tracker.invalid)', foreground: 'var(--private)', borderColor: 'red;display:none' }
    const json = { type: 'doc', content: [{ type: 'card', attrs: { appearance }, content: [{ type: 'paragraph' }] }] }
    const html = createStandalonePageRendering(json, { origin }).html
    expect(html).not.toMatch(/position:fixed|tracker|display:none|500px|-1px/)
    expect(normalizeAuthoredDocument(json).content[0]).toMatchObject({ appearance: boxDefaults.card })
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
