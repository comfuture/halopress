import { renderArticle } from '../server/site/document'
import { describe, expect, it } from 'vitest'
import {
  formatPresentationDate,
  isRichTextPresentationField,
  reservedPresentationFieldIds,
  safePresentationLink
} from '../shared/schema-presentation'
import { normalizeAuthoredDocument } from '../shared/authored-document'

describe('public presentation UI contracts', () => {
  it('keeps SSR formatting deterministic and allows only safe absolute or relative links', () => {
    expect(formatPresentationDate('2026-07-14T05:00:00.000Z', false, 'en')).toBe('Jul 14, 2026')
    expect(formatPresentationDate('2026-07-14', false, 'en')).toBe('Jul 14, 2026')
    expect(formatPresentationDate('2026-07-14T00:30', true, 'en')).toBe('Jul 14, 2026, 12:30 AM')
    expect(safePresentationLink('/about')).toBe('/about')
    expect(safePresentationLink('#contact')).toBe('#contact')
    expect(safePresentationLink('?page=2')).toBe('?page=2')
    expect(safePresentationLink('https://example.com/path')).toBe('https://example.com/path')
    expect(safePresentationLink('javascript:alert(1)')).toBeNull()
  })

  it('deduplicates legacy fallback slots before schemas are republished', async () => {
    const { resolveSchemaPresentation } = await import('../shared/schema-presentation')
    const presentation = resolveSchemaPresentation({
      fields: [
        { fieldId: 'title-id', key: 'title', kind: 'string' },
        { fieldId: 'cover-id', key: 'cover', kind: 'asset' }
      ]
    })
    expect(presentation.slots.title).toEqual({ fieldId: 'title-id', fieldKey: 'title' })
    expect(presentation.slots.description).toBeUndefined()
    expect(presentation.slots.image).toEqual({ fieldId: 'cover-id', fieldKey: 'cover' })
    expect(presentation.slots.gallery).toBeUndefined()
  })

  it('leaves price fields available to non-catalog detail templates', () => {
    const slots = { price: { fieldId: 'price-id', fieldKey: 'price' } }
    expect(reservedPresentationFieldIds({ detailTemplate: 'document', slots })).not.toContain('price-id')
    expect(reservedPresentationFieldIds({ detailTemplate: 'article', slots })).not.toContain('price-id')
    expect(reservedPresentationFieldIds({ detailTemplate: 'catalog', slots })).toContain('price-id')
  })

  it('routes rich-text description slots through the native renderer with marks and media intact', async () => {
    const field = {
      fieldId: 'summary-id',
      fieldKey: 'summary',
      kind: 'richtext',
      renderer: 'long_text'
    }
    const content = {
      summary: {
        type: 'doc',
        content: [{
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Portable summary', marks: [{ type: 'bold' }] },
            { type: 'image', attrs: { src: '/assets/summary-image/raw', alt: 'Summary media' } }
          ]
        }]
      }
    }
    const normalized = normalizeAuthoredDocument(content.summary)
    expect(isRichTextPresentationField(field)).toBe(true)
    expect(normalized.content[0]).toMatchObject({
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Portable summary', marks: [{ type: 'bold' }] },
        { type: 'image', src: '/assets/summary-image/raw', alt: 'Summary media' }
      ]
    })
    const html = renderArticle(content, { fields: [{ key: 'summary', fieldId: field.fieldId, kind: field.kind }] }, { origin: 'https://example.org' }, 'Title')
    expect(html).toContain('<strong>Portable summary</strong>')
    expect(html).toContain('https://example.org/assets/summary-image/raw')
  })
})
