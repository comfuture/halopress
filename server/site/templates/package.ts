import { createHash } from 'node:crypto'
import { isSafePageUrl } from '../../../shared/page-blocks'
import { normalizePublicPath } from '../../../shared/public-routing'
import { siteMenuDocumentSchema } from '../../../shared/site-menu'
import { layoutDocumentSchema } from '../../../shared/site-layout'
import { siteTemplateSchema, type SiteTemplate, type TemplateInstallation, type TemplatePlan } from '../../../shared/site-template'
import { normalizePageContent } from '../../cms/page-content'
import { extractDocumentAssetIds } from '../../cms/asset-refs'
import { badRequest } from '../../utils/http'

export function digest(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}

function unique(items: string[]) {
  if (new Set(items).size !== items.length) throw badRequest('Duplicate package key, option or path')
}

export function parseTemplate(input: unknown) {
  const parsed = siteTemplateSchema.safeParse(input)
  if (!parsed.success) throw badRequest('Unsupported Site Template', parsed.error.flatten())
  const template = parsed.data
  if (template.preview || template.capabilities.includes('assets')) throw badRequest('Packaged media is not supported in this version')
  unique(template.pages.map(p => p.key))
  unique(template.pages.map(p => normalizePublicPath(p.path)))
  unique(template.schema.fields.map(f => f.key))
  for (const f of template.schema.fields) unique((f.enumValues ?? []).map(v => v.value))
  if (!template.pages.some(p => p.key === template.home)) throw badRequest('Unknown home Page')
  return template
}

function reference(ids: Record<string, string>, key: unknown) {
  if (typeof key !== 'string' || !Object.hasOwn(ids, key)) throw badRequest('Unknown package reference')
  return ids[key]!
}

export function bindResources(
  template: SiteTemplate,
  ids: TemplateInstallation,
  pages: TemplatePlan['pages']
) {
  const paths = new Map(template.pages.map((p, index) => [p.path, pages[index]!.path]))
  paths.set('/' + template.schema.key, '/' + ids.schemaKey)
  const embeds = new Map<string, string[]>()
  // Resolve keys in the same data contract for nested Menu links, Page
  // placements and widget filters. Never resolve a component from a package.
  function bind(input: unknown, owner?: string): unknown {
    if (Array.isArray(input)) return input.map(item => bind(item, owner))
    if (!input || typeof input !== 'object') return input
    const obj = input as Record<string, unknown>
    const result: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(obj)) {
      if (/^(?:__proto__|constructor|prototype|html|css|style|class|script|component|template|on[A-Z]|src|assetId|contentId)/.test(key)) {
        throw badRequest('Unsupported package property')
      }
      if (key === 'schemaKey') {
        if (value !== template.schema.key) throw badRequest('Unknown package Schema')
        result[key] = ids.schemaKey
      } else if (key === 'fieldId') {
        const field = template.schema.fields.find(f => f.key === value)
        if (!field || field.kind !== 'enum' || (Array.isArray(obj.values)
          && obj.values.some(v => !field.enumValues?.some(option => option.value === v)))) {
          throw badRequest('Unknown package filter or option')
        }
        result[key] = reference(ids.fieldIds, value)
      } else if (key === 'pageId' || (key === 'morePageId' && value)) {
        const target = reference(ids.pageIds, value)
        result[key] = target
        if (owner && key === 'pageId' && obj.kind === 'page') embeds.get(owner)!.push(target)
      } else if (key === 'href' && typeof value === 'string') {
        if (!isSafePageUrl(value)) throw badRequest('Unsafe package link')
        const path = value.split(/[?#]/, 1)[0]!
        result[key] = (paths.get(path) ?? path) + value.slice(path.length)
      } else {
        result[key] = bind(value, owner)
      }
    }
    return result
  }

  const layout = structuredClone(template.layout)
  layout.layoutId = ids.layoutId
  for (const element of layout.elements) {
    if (element.type === 'menu') element.props.menuSetId = ids.menuId
  }
  const linkedPages = pages.map((p, index) => {
    const id = reference(ids.pageIds, p.key)
    embeds.set(id, [])
    const content = normalizePageContent(bind(template.pages[index]!.content, id), { mode: 'publish' })
    if (extractDocumentAssetIds(content).length) throw badRequest('Local asset IDs cannot be imported')
    return { ...p, id, content }
  })
  const visited = new Set<string>()
  function checkReferences(id: string, seen: Set<string>) {
    if (visited.has(id)) return
    if (seen.has(id)) throw badRequest('Circular Page reference')
    for (const next of embeds.get(id) ?? []) checkReferences(next, new Set([...seen, id]))
    visited.add(id)
  }
  for (const id of embeds.keys()) checkReferences(id, new Set())
  const samples = template.samples.map(sample => {
    const data = { ...sample.content, title: sample.title }
    for (const field of template.schema.fields) {
      if (field.kind === 'asset' && sample.content[field.key]) throw badRequest('Local assets cannot be imported')
    }
    if (extractDocumentAssetIds(data).length) throw badRequest('Local asset IDs cannot be imported')
    return bind(data) as Record<string, unknown>
  })
  return {
    layout: layoutDocumentSchema.parse(layout),
    menu: siteMenuDocumentSchema.parse(bind(template.menu)),
    pages: linkedPages,
    samples
  }
}
