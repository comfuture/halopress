import { z } from 'zod'
import { isSafePageUrl } from './page-blocks'

const id = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/)
const resourceId = z.string().min(1).max(128)
const anchor = {
  id,
  after: z.number().int().min(1).max(24),
  scope: z.enum(['first', 'each']).default('first')
}

const placement = z.discriminatedUnion('kind', [
  z.object({ ...anchor, kind: z.literal('page'), pageId: resourceId }).strict(),
  z.object({ ...anchor, kind: z.literal('text'), text: z.string().trim().min(1).max(2000) }).strict(),
  z.object({
    ...anchor,
    kind: z.literal('banner'),
    assetId: z.string().regex(/^[\w-]{1,128}$/),
    alt: z.string().trim().min(1).max(240),
    href: z.string().max(2048).refine(isSafePageUrl).default(''),
    sponsored: z.boolean().default(true)
  }).strict()
])

const filterValues = z.array(z.string().min(1).max(256)).max(10)
const filter = z.object({
  fieldId: resourceId,
  variable: z.string().regex(/^(?:(?:query|path)\.)?[A-Za-z][A-Za-z0-9_-]{0,63}$/).optional(),
  values: filterValues,
  fallback: z.union([z.literal('skip'), filterValues.min(1)]).optional()
}).strict().refine(filter => filter.variable || (filter.values.length > 0 && filter.fallback === undefined))

// Keep the stored key used by existing Pages and starter packages.
export const MAX_FEED_OFFSET = 1000
const feed = z.object({
  version: z.literal(1).default(1),
  id,
  schemaKey: z.string().regex(/^[a-z0-9][a-z0-9_]{0,127}$/),
  heading: z.string().max(120).default(''),
  filters: z.array(filter).max(4).default([]),
  limit: z.number().int().min(1).max(24).default(5),
  skip: z.number().int().min(0).max(MAX_FEED_OFFSET).default(0),
  display: z.enum(['list', 'blog', 'cards', 'preview']).default('list'),
  order: z.enum(['asc', 'desc']).default('desc'),
  navigation: z.enum(['none', 'pages', 'more']).default('more'),
  morePageId: z.string().max(128).default(''),
  placements: z.array(placement).max(8).default([])
}).strict()

export const contentListSchema = feed.refine(list =>
  new Set(list.filters.map(item => item.fieldId)).size === list.filters.length
    && new Set(list.placements.map(item => item.id)).size === list.placements.length
    && list.placements.every(slot => slot.after <= list.limit)
    && (list.display !== 'preview' || (list.limit === 1 && list.navigation === 'none' && !list.morePageId && !list.placements.length)),
'Check filters, presentation and story positions.')

export const contentPreviewSchema = feed.extend({
  display: z.literal('preview').default('preview'),
  limit: z.literal(1).default(1),
  navigation: z.literal('none').default('none'),
  morePageId: z.literal('').default(''),
  placements: z.array(z.never()).max(0).default([])
}).refine(list => new Set(list.filters.map(item => item.fieldId)).size === list.filters.length,
  'Choose distinct filter fields.')

export function isFeedBlock(type: unknown): type is 'contentList' | 'contentPreview' {
  return type === 'contentList' || type === 'contentPreview'
}

export function feedSchema(type: string) {
  return type === 'contentPreview' ? contentPreviewSchema : contentListSchema
}

export type ContentList = z.infer<typeof contentListSchema>
export type ContentPlacement = ContentList['placements'][number]

export function contentLists(document: unknown): ContentList[] {
  const pending = [document]
  const lists: ContentList[] = []
  const ids = new Set<string>()
  let visited = 0
  let rows = 0
  while (pending.length) {
    if (++visited > 10000) throw new Error('Page exceeds the editor limit.')
    const node = pending.pop() as { type?: string, attrs?: unknown, content?: unknown[] } | undefined
    if (isFeedBlock(node?.type)) {
      const parsed = feedSchema(node.type).safeParse(node.attrs)
      if (!parsed.success) throw new Error('Check the source, offset and display of each list or preview.')
      const list = parsed.data
      if (ids.has(list.id)) throw new Error('List and preview IDs must be unique within the Page.')
      ids.add(list.id)
      lists.push(list)
      rows += list.limit
      if (rows > 120 || lists.length > 12) throw new Error('Use up to 12 lists and 120 stories per Page.')
    }
    if (Array.isArray(node?.content)) {
      for (let i = node.content.length - 1; i >= 0; i--) pending.push(node.content[i])
    }
  }
  return lists
}
