import { escapePortableHtml as escape } from '../../shared/portable-content'
import type { StandaloneSchemaField } from '../../shared/standalone-document'
import { formatPresentationDate, hasRenderableValue, resolveSchemaPresentation, safePresentationLink } from '../../shared/schema-presentation'
import { createStandaloneStructuredContentRendering, type StandaloneOptions } from '../utils/standalone-document-renderer'

type Field = { fieldKey: string, title?: string, renderer: string, kind: string }

function gallery(value: unknown, label = '') {
  const images = Array.isArray(value) ? value : [value]
  return images.map((item) => {
    const id = typeof item === 'string' ? item : item?.assetId
    if (typeof id !== 'string' || !/^[\w-]+$/.test(id)) return ''
    const alt = typeof item?.alt === 'string' ? item.alt : label
    const caption = typeof item?.caption === 'string' ? `<figcaption>${escape(item.caption)}</figcaption>` : ''
    return `<figure><img loading="lazy" src="/assets/${id}/raw" alt="${escape(alt)}">${caption}</figure>`
  }).join('')
}

export function renderArticle(content: Record<string, unknown>, registry: { fields: StandaloneSchemaField[] }, options: StandaloneOptions, fallback: string) {
  const rendering = createStandaloneStructuredContentRendering(content, registry.fields, options)
  const presentation = resolveSchemaPresentation(registry)
  const fields: Field[] = presentation.fields
  const used = new Set<string>()

  function fieldHtml(field: Field) {
    const value = content[field.fieldKey]
    if (!hasRenderableValue(value)) return ''
    if (field.kind === 'richtext') return rendering.fields[field.fieldKey]?.html ?? ''
    switch (field.renderer) {
      case 'asset':
      case 'asset_gallery': return gallery(value, field.title)
      case 'link': {
        const href = safePresentationLink(value)
        return href ? `<a rel="noopener noreferrer" href="${escape(href)}">${escape(String(value))}</a>` : ''
      }
      case 'boolean': return value ? 'Yes' : 'No'
      case 'datetime':
      case 'date': return escape(formatPresentationDate(value, field.renderer === 'datetime'))
      case 'reference':
      case 'reference_list': return Array.isArray(value) ? `${value.length} related items` : 'Related content'
      case 'long_text': return `<p class="long-text">${escape(String(value))}</p>`
      default: return escape(String(value))
    }
  }

  function slot(name: string) {
    const key = presentation.slots?.[name]?.fieldKey
    const field = fields.find(item => item.fieldKey === key)
    if (!field || used.has(key)) return ''
    used.add(key)
    return fieldHtml(field)
  }
  const title = slot('title') || escape(fallback)
  const intro = slot('description')
  const media = slot('image')
  const price = presentation.detailTemplate === 'catalog' ? slot('price') : ''
  const body = slot('body')
  const images = slot('gallery')
  const details = fields.filter(field => !used.has(field.fieldKey)).map((field) => {
    const html = fieldHtml(field)
    return html ? `<dt>${escape(field.title || field.fieldKey)}</dt><dd>${html}</dd>` : ''
  }).join('')
  return `<article data-site-richtext-renderer><header><h1>${title}</h1>${intro}</header>${media}${price ? `<strong>${price}</strong>` : ''}${body}${images}${details ? `<dl>${details}</dl>` : ''}</article>`
}
