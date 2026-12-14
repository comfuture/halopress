import { h } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { describe, expect, it } from 'vitest'

import SiteTextNode from '../app/components/site-document/SiteTextNode'
import { normalizePageContent } from '../server/cms/page-content'
import {
  AUTHORED_DOCUMENT_MAX_TEXT_LENGTH,
  normalizeAuthoredDocument
} from '../shared/authored-document'
import { resolvePageBlock } from '../shared/page-blocks'

describe('page block registry', () => {
  it('resolves only code-owned components and strips unchecked properties', () => {
    const resolved = resolvePageBlock({
      component: 'pageCard',
      props: {
        title: 'Safe card',
        to: '/articles/1',
        target: '_blank',
        ui: { root: 'fixed inset-0' },
        class: 'fixed inset-0',
        onClick: 'alert(1)'
      },
      advanced: { is: 'script', onClick: 'alert(1)' },
      media: { url: '/assets/card/raw', alt: 'Card', class: 'fixed inset-0' }
    })

    expect(resolved).toEqual({
      status: 'known',
      key: 'pageCard',
      props: {
        title: 'Safe card',
        description: '',
        to: '/articles/1',
        target: '_blank'
      },
      media: { url: '/assets/card/raw', alt: 'Card' }
    })
  })

  it('uses deterministic fallbacks for unknown and malformed blocks', () => {
    expect(resolvePageBlock({ component: 'RetiredMarketingWidget', props: {} })).toEqual({
      status: 'unknown',
      key: 'RetiredMarketingWidget',
      reason: 'Unsupported page block'
    })
    expect(resolvePageBlock({
      component: 'pageCard',
      props: { title: 'Unsafe', to: 'javascript:alert(1)' }
    })).toEqual({
      status: 'malformed',
      key: 'pageCard',
      reason: 'Invalid page block properties'
    })
  })

  it('resolves reviewed composite blocks and strips unchecked nested properties', () => {
    expect(resolvePageBlock({
      component: 'pageFAQ',
      props: {
        title: 'Questions',
        items: [{ question: 'Is it safe?', answer: 'Yes.', class: 'fixed' }],
        onClick: 'alert(1)'
      },
      media: {}
    })).toEqual({
      status: 'known',
      key: 'pageFAQ',
      props: {
        title: 'Questions',
        items: [{ question: 'Is it safe?', answer: 'Yes.' }]
      },
      media: {}
    })
  })
})

describe('page document renderer', () => {
  const fixture = {
    type: 'doc',
    content: [
      {
        type: 'heading',
        attrs: { level: 2, class: 'unchecked' },
        content: [{ type: 'text', text: 'Ordinary heading', marks: [{ type: 'bold' }] }]
      },
      {
        type: 'paragraph',
        content: [{
          type: 'text',
          text: 'Unsafe link becomes plain text',
          marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)', class: 'unchecked' } }]
        }]
      },
      {
        type: 'pageBlock',
        attrs: { component: 'pageHero', props: { title: 'Hero' }, advanced: { class: 'unchecked' } }
      },
      {
        type: 'pageBlock',
        attrs: { component: 'RetiredBlock', props: { preserved: true } }
      },
      { type: 'paragraph', content: [{ type: 'text', text: 'After blocks' }] }
    ]
  }

  it('normalizes ordinary Tiptap nodes and Page blocks without mutating canonical JSON', () => {
    const before = JSON.stringify(fixture)
    const first = normalizeAuthoredDocument(fixture, { allowPageBlocks: true, allowPageHero: true })
    const second = normalizeAuthoredDocument(fixture, { allowPageBlocks: true, allowPageHero: true })

    expect(first).toEqual(second)
    expect(first.content.map(node => node.type)).toEqual(['heading', 'paragraph', 'pageBlock', 'pageBlock', 'paragraph'])
    expect(first.content[0]).toMatchObject({
      type: 'heading',
      id: 'halo-heading-ordinary-heading',
      content: [{ type: 'text', text: 'Ordinary heading', marks: [{ type: 'bold' }] }]
    })
    expect(first.content[1]).toMatchObject({
      type: 'paragraph',
      content: [{ type: 'text', marks: [] }]
    })
    expect(first.content[3]).toMatchObject({
      type: 'pageBlock',
      attrs: { component: 'RetiredBlock', props: { preserved: true } }
    })
    expect(JSON.stringify(first)).not.toContain('javascript:')
    expect(JSON.stringify(first)).not.toContain('unchecked')
    expect(JSON.stringify(fixture)).toBe(before)
  })

  it('sanitizes arbitrary Tiptap attributes and unsafe media', () => {
    const sanitized = normalizeAuthoredDocument({
      type: 'doc',
      content: [
        { type: 'image', attrs: { src: 'data:text/html;base64,WA==', class: 'fixed' } },
        { type: 'paragraph', attrs: { class: 'fixed', textAlign: 'center' }, content: [{ type: 'text', text: '<safe>' }] }
      ]
    })
    expect(sanitized).toMatchObject({
      type: 'doc',
      content: [
        { type: 'fallback', message: '[Unsupported content: image]' },
        { type: 'paragraph', textAlign: 'center', content: [{ type: 'text', text: '<safe>', marks: [] }] }
      ],
      truncated: false
    })
  })

  it('renders only canonical site-owned assets in native rich text', () => {
    const normalized = normalizeAuthoredDocument({
      type: 'doc',
      content: [
        { type: 'image', attrs: { src: 'https://tracker.example/pixel.png' } },
        { type: 'image', attrs: { src: 'http://127.0.0.1/private.png' } },
        { type: 'image', attrs: { src: '/api/private/image' } },
        { type: 'image', attrs: { src: '/assets/native-image/raw?revision=2#preview', alt: 'Native image' } }
      ]
    })

    expect(normalized.content).toEqual([
      { type: 'fallback', message: '[Unsupported content: image]' },
      { type: 'fallback', message: '[Unsupported content: image]' },
      { type: 'fallback', message: '[Unsupported content: image]' },
      {
        type: 'image',
        src: '/assets/native-image/raw?revision=2#preview',
        alt: 'Native image'
      }
    ])
  })

  it('filters every non-canonical native Page-block image without mutating raw JSON', () => {
    const document = {
      type: 'doc',
      content: [
        {
          type: 'pageBlock',
          attrs: {
            component: 'pageHero',
            props: { title: 'Tracked media' },
            media: { url: 'https://tracker.example/pixel.png', alt: 'Tracker' }
          }
        },
        {
          type: 'pageBlock',
          attrs: {
            component: 'pageLogos',
            props: {
              title: 'Logos',
              items: [
                { name: 'Private', src: '/api/private/logo', alt: 'Private logo' },
                { name: 'Owned', src: '/assets/owned-logo/raw', alt: 'Owned logo' }
              ]
            },
            media: {}
          }
        }
      ]
    }
    const before = structuredClone(document)
    const normalized = normalizeAuthoredDocument(document, { allowPageBlocks: true })

    expect(document).toEqual(before)
    expect(normalized.content[0]).toMatchObject({
      type: 'pageBlock',
      attrs: {
        component: 'pageHero',
        props: { title: 'Tracked media' },
        media: { alt: 'Tracker' }
      }
    })
    expect(normalized.content[1]).toMatchObject({
      type: 'pageBlock',
      attrs: {
        component: 'pageLogos',
        props: {
          items: [
            { name: 'Private', alt: 'Private logo' },
            { name: 'Owned', src: '/assets/owned-logo/raw', alt: 'Owned logo' }
          ]
        }
      }
    })
    expect(JSON.stringify(normalized)).not.toContain('tracker.example')
    expect(JSON.stringify(normalized)).not.toContain('/api/private/logo')
  })

  it('accepts listItem only as a direct child of a list', () => {
    const item = {
      type: 'listItem',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Item' }] }]
    }
    const normalized = normalizeAuthoredDocument({
      type: 'doc',
      content: [
        item,
        { type: 'blockquote', content: [structuredClone(item)] },
        { type: 'bulletList', content: [structuredClone(item)] }
      ]
    })

    expect(normalized.content[0]).toEqual({
      type: 'fallback',
      message: '[Unsupported content: listItem]'
    })
    expect(normalized.content[1]).toEqual({
      type: 'blockquote',
      content: [{ type: 'fallback', message: '[Unsupported content: listItem]' }]
    })
    expect(normalized.content[2]).toEqual({
      type: 'bulletList',
      content: [{
        type: 'listItem',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Item', marks: [] }] }]
      }]
    })
  })

  it('keeps malformed child fallbacks context-valid without traversing hidden subtrees', () => {
    const hiddenChildren = Array.from({ length: 2_100 }, (_, index) => ({
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: `Hidden ${index}` }]
    }))
    const normalized = normalizeAuthoredDocument({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Before' },
            { type: 'mystery', content: hiddenChildren },
            { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Nested' }] }
          ]
        },
        {
          type: 'bulletList',
          content: [{ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Not a list item' }] }]
        },
        {
          type: 'codeBlock',
          content: [{ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Not code text' }] }]
        }
      ]
    })

    expect(normalized.truncated).toBe(false)
    expect(normalized.outline).toEqual([])
    expect(normalized.content[0]).toEqual({
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Before', marks: [] },
        { type: 'text', text: '[Unsupported content: mystery]', marks: [] },
        { type: 'text', text: '[Unsupported content: heading]', marks: [] }
      ]
    })
    expect(normalized.content[1]).toEqual({
      type: 'bulletList',
      content: [{
        type: 'listItem',
        content: [{
          type: 'paragraph',
          content: [{ type: 'text', text: '[Unsupported content: heading]', marks: [] }]
        }]
      }]
    })
    expect(normalized.content[2]).toEqual({
      type: 'codeBlock',
      content: [{ type: 'text', text: '[Unsupported content: heading]', marks: [] }]
    })
  })

  it('deduplicates adversarial marks before native Vue SSR', async () => {
    const normalized = normalizeAuthoredDocument({
      type: 'doc',
      content: [{
        type: 'paragraph',
        content: [{
          type: 'text',
          text: 'Bounded marks',
          marks: Array.from({ length: 4_096 }, () => ({ type: 'bold' }))
        }]
      }]
    })
    const paragraph = normalized.content[0]
    if (paragraph?.type !== 'paragraph') throw new Error('Expected a normalized paragraph')
    const text = paragraph.content[0]
    if (text?.type !== 'text') throw new Error('Expected normalized text')

    expect(text.marks).toEqual([{ type: 'bold' }])
    await expect(renderToString(h(SiteTextNode, { node: text }))).resolves.toBe('<strong>Bounded marks</strong>')
  })

  it('falls back when one authored text node exceeds the shared rendering ceiling', () => {
    const normalized = normalizeAuthoredDocument({
      type: 'doc',
      content: [{
        type: 'paragraph',
        content: [{ type: 'text', text: 'x'.repeat(AUTHORED_DOCUMENT_MAX_TEXT_LENGTH + 1) }]
      }]
    })

    expect(normalized).toEqual({
      type: 'doc',
      content: [{
        type: 'paragraph',
        content: [{ type: 'text', text: 'Content exceeds rendering limits', marks: [] }]
      }],
      outline: [],
      truncated: true
    })
  })

  it('applies the same text ceiling to legacy strings without changing reasonable content', () => {
    expect(normalizeAuthoredDocument('Reasonable legacy content')).toEqual({
      type: 'doc',
      content: [{
        type: 'paragraph',
        content: [{ type: 'text', text: 'Reasonable legacy content', marks: [] }]
      }],
      outline: [],
      truncated: false
    })

    expect(normalizeAuthoredDocument('x'.repeat(AUTHORED_DOCUMENT_MAX_TEXT_LENGTH + 1))).toEqual({
      type: 'doc',
      content: [{
        type: 'paragraph',
        content: [{ type: 'text', text: 'Content exceeds rendering limits', marks: [] }]
      }],
      outline: [],
      truncated: true
    })
  })

  it('rejects non-documents at storage validation', () => {
    expect(() => normalizePageContent({ type: 'script', content: [] })).toThrow('Page content must be a Tiptap document')
  })
})
