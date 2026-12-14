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

const filter = z.object({
  fieldId: resourceId,
  values: z.array(z.string().min(1).max(240)).min(1).max(10)
}).strict()

export const contentListSchema = z.object({
  version: z.literal(1).default(1),
  id,
  schemaKey: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,127}$/),
  heading: z.string().max(120).default(''),
  filters: z.array(filter).max(4).default([]),
  limit: z.number().int().min(1).max(24).default(5),
  skip: z.number().int().min(0).max(24).default(0),
  display: z.enum(['list', 'blog', 'cards']).default('list'),
  order: z.enum(['asc', 'desc']).default('desc'),
  navigation: z.enum(['none', 'pages', 'more']).default('more'),
  morePageId: z.string().max(128).default(''),
  placements: z.array(placement).max(8).default([])
}).strict().refine(list =>
  new Set(list.filters.map(item => item.fieldId)).size === list.filters.length
    && new Set(list.placements.map(item => item.id)).size === list.placements.length
    && list.placements.every(slot => slot.after <= list.limit)
    && (!list.skip || list.navigation !== 'pages'),
'Check for duplicate fields, skipped stories in a paged list or placements beyond its end.')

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
    if (node?.type === 'contentList') {
      const parsed = contentListSchema.safeParse(node.attrs)
      if (!parsed.success) throw new Error('Check the source, display and placements of each Content List.')
      const list = parsed.data
      if (ids.has(list.id)) throw new Error('Content List IDs must be unique within the Page.')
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
