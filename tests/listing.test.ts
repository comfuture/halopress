import { describe, expect, it } from 'vitest'
import { buildListingProjection, inferListingSelection } from '../server/cms/listing'
import type { SchemaRegistry } from '../server/cms/types'

function createRegistry(fields: SchemaRegistry['fields']): SchemaRegistry {
  return {
    schemaKey: 'article',
    version: 1,
    title: 'Article',
    fields,
    relations: []
  }
}

describe('inferListingSelection', () => {
  it('prefers conventional keys before falling back by kind', () => {
    const registry = createRegistry([
      { fieldId: '1', key: 'headline', kind: 'string' },
      { fieldId: '2', key: 'summary', kind: 'text' },
      { fieldId: '3', key: 'cover', kind: 'asset' },
      { fieldId: '4', key: 'title', kind: 'string' }
    ])

    expect(inferListingSelection(registry)).toEqual({
      titleFieldKey: 'title',
      descriptionFieldKey: 'summary',
      imageFieldKey: 'cover'
    })
  })

  it('falls back to the first compatible field when exact keys are absent', () => {
    const registry = createRegistry([
      { fieldId: '1', key: 'headline', kind: 'string' },
      { fieldId: '2', key: 'body', kind: 'richtext' },
      { fieldId: '3', key: 'heroAsset', kind: 'asset' }
    ])

    expect(inferListingSelection(registry)).toEqual({
      titleFieldKey: 'headline',
      descriptionFieldKey: 'body',
      imageFieldKey: 'heroAsset'
    })
  })
})

describe('buildListingProjection', () => {
  it('chooses the first managed editor image in field and document order without an image field', () => {
    const registry = createRegistry([
      { fieldId: 'a', key: 'story', kind: 'richtext' },
      { fieldId: 'b', key: 'notes', kind: 'richtext' }
    ])
    registry.listing = { imageFieldKey: null }
    const image = (src: string) => ({ type: 'image', attrs: { src } })
    const content = {
      metadata: image('/assets/ignored/raw'),
      notes: { type: 'doc', content: [image('/assets/notes/raw')] },
      story: { type: 'doc', content: [
        { type: 'text', text: '/assets/link/raw' },
        image('https://other.example/assets/track/raw'), image('/assets/../private/raw'),
        { type: 'blockquote', content: [image('/assets/first-a_1/raw?rev=2#preview')] },
        image('/assets/second/raw')
      ] }
    }
    expect(buildListingProjection({ registry, content }).image).toBe('/assets/first-a_1/raw')
    content.story.content.splice(3)
    expect(buildListingProjection({ registry, content }).image).toBe('/assets/notes/raw')
    content.notes.content.length = 0
    expect(buildListingProjection({ registry, content }).image).toBeNull()
  })

  it('keeps a selected cover or gallery ahead of the editor fallback', () => {
    for (const kind of ['asset', 'asset_list'] as const) {
      const registry = createRegistry([
        { fieldId: 'a', key: 'cover', kind },
        { fieldId: 'b', key: 'body', kind: 'richtext' }
      ])
      const body = { type: 'doc', content: [{ type: 'image', attrs: { src: '/assets/inline/raw' } }] }
      const cover = kind === 'asset' ? 'hero' : [{ assetId: 'hero' }]
      expect(buildListingProjection({ registry, content: { body, cover } }).image).toBe('/assets/hero/raw')
      expect(buildListingProjection({ registry, content: { body, cover: kind === 'asset' ? '' : [] } }).image).toBe('/assets/inline/raw')
    }
  })

  it('derives title, description, and image from selected fields', () => {
    const registry = createRegistry([
      { fieldId: '1', key: 'title', kind: 'string' },
      { fieldId: '2', key: 'summary', kind: 'text' },
      { fieldId: '3', key: 'cover', kind: 'asset' }
    ])

    expect(buildListingProjection({
      registry,
      content: {
        title: ' Hello world ',
        summary: 'Line one\nLine two',
        cover: 'asset_123'
      }
    })).toMatchObject({
      title: 'Hello world',
      description: 'Line one Line two',
      image: '/assets/asset_123/raw'
    })
  })

  it('extracts plain text from richtext and truncates long descriptions', () => {
    const registry = createRegistry([
      { fieldId: '1', key: 'title', kind: 'string' },
      { fieldId: '2', key: 'body', kind: 'richtext' }
    ])

    const longText = 'a'.repeat(220)
    const projection = buildListingProjection({
      registry,
      content: {
        title: 'Post',
        body: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: longText }]
            }
          ]
        }
      }
    })

    expect(projection.title).toBe('Post')
    expect(projection.description).toBe(`${'a'.repeat(200)}...`)
    expect(projection.image).toBeNull()
  })

  it('uses explicit registry listing mappings instead of inferred defaults', () => {
    const registry = createRegistry([
      { fieldId: '1', key: 'title', kind: 'string' },
      { fieldId: '2', key: 'headline', kind: 'string' },
      { fieldId: '3', key: 'summary', kind: 'text' }
    ])
    registry.listing = {
      titleFieldKey: 'headline',
      descriptionFieldKey: 'summary',
      imageFieldKey: null
    }

    expect(buildListingProjection({
      registry,
      content: {
        title: 'Default title',
        headline: 'Mapped title',
        summary: 'Mapped summary'
      }
    })).toMatchObject({
      title: 'Mapped title',
      description: 'Mapped summary',
      image: null,
      titleFieldKey: 'headline',
      descriptionFieldKey: 'summary',
      imageFieldKey: null
    })
  })

  it('preserves explicit null listing mappings instead of falling back', () => {
    const registry = createRegistry([
      { fieldId: '1', key: 'title', kind: 'string' },
      { fieldId: '2', key: 'summary', kind: 'text' }
    ])
    registry.listing = {
      titleFieldKey: null,
      descriptionFieldKey: null,
      imageFieldKey: null
    }

    expect(buildListingProjection({
      registry,
      content: {
        title: 'Default title',
        summary: 'Default summary'
      }
    })).toMatchObject({
      title: null,
      description: null,
      image: null,
      titleFieldKey: null,
      descriptionFieldKey: null,
      imageFieldKey: null
    })
  })
})
