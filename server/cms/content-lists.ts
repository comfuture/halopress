import { bindPageDocument, pageVariables, type PageVariables } from '../../shared/page-variables'
import { createHash } from 'node:crypto'
import { and, asc, desc, eq, gt, inArray, lt, ne, notInArray, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { contentLists, type ContentList } from '../../shared/content-list'
import { collectionHref } from '../../shared/collection-filters'
import { publicPathToHref } from '../../shared/public-routing'
import type { Db } from '../db/db'
import {
  asset, content, contentListing as listing, contentSearchData as search, page, publicationRevision,
  publicRoute, schema, schemaActive, schemaRole, searchConfig
} from '../db/schema'
import { badRequest } from '../utils/http'
import { assertPublishedFieldCompatibility, loadPublishedSchemaFieldsByKey } from './published-search'
import { extractRichText, normalizeText } from './listing'
import { coerceSearchValue } from './search-helpers'
import type { SchemaRegistry } from './types'

type PageBody = { id: string, content: unknown }
type PageReference = PageBody & { path: string }
type Config = typeof searchConfig.$inferSelect
type Source = { fields: SchemaRegistry['fields'], configs: Config[] }
type Story = Pick<typeof listing.$inferSelect, 'contentId' | 'title' | 'description' | 'createdAt' | 'image'> & {
  path: string
  category: string | null
}

async function loadPages(db: Db, ids: string[], includeBodies = true) {
  if (!ids.length) return []
  const rows: { id: string, path: string, json: string }[] = await db.select({
    id: page.id, path: publicRoute.path, json: includeBodies ? publicationRevision.contentJson : sql`'null'`
  }).from(page)
    .innerJoin(publicationRevision, and(
      eq(publicationRevision.id, page.publishedRevisionId),
      eq(publicationRevision.documentKind, 'page'), eq(publicationRevision.documentId, page.id)
    ))
    .innerJoin(publicRoute, and(
      sql`instr(${publicRoute.path}, '[') = 0`, eq(publicRoute.documentKind, 'page'), eq(publicRoute.documentId, page.id), eq(publicRoute.routeKind, 'canonical')
    ))
    .where(and(inArray(page.id, ids), ne(page.status, 'deleted')))
  return rows.map(row => ({ id: row.id, path: row.path, content: JSON.parse(row.json) }))
}

// Discover references breadth first, then account for repeated placements separately.
// Preview and publication reject broken references. Live reads omit a withdrawn insert.
async function resources(db: Db, root: PageBody, strict: boolean) {
  const pages = new Map<string, PageReference>()
  const moreIds = new Set<string>()
  const assetIds = new Set<string>()
  const keys = new Set<string>()
  const filtered = new Set<string>()
  const visited = new Set([root.id])
  let bodies = [root]
  for (let level = 0; bodies.length; level++) {
    const ids = new Set<string>()
    for (const body of bodies) {
      for (const list of contentLists(body.content)) {
        keys.add(list.schemaKey)
        if (list.filters.length) filtered.add(list.schemaKey)
        if (list.morePageId) moreIds.add(list.morePageId)
        for (const slot of list.placements) {
          if (slot.kind === 'banner') assetIds.add(slot.assetId)
          if (slot.kind === 'page') ids.add(slot.pageId)
        }
      }
    }
    const next = [...ids].filter(id => !visited.has(id))
    if (next.length + visited.size > 17 || assetIds.size > 24 || keys.size > 12) throw badRequest('Too many Content List references')
    if (level >= 3) break
    const loaded = await loadPages(db, next)
    bodies = loaded
    for (const id of next) visited.add(id)
    for (const body of loaded) pages.set(body.id, body)
  }
  // A More destination is a link. It must not consume the linked Page's
  // resources or cause a false embed cycle.
  const links = [...moreIds].filter(id => !pages.has(id))
  if (links.length > 12) throw badRequest('Too many More links')
  for (const link of await loadPages(db, links, false)) pages.set(link.id, link)
  let nodes = 0
  let count = 0
  function walk(body: PageBody, path: string[]) {
    for (const list of contentLists(body.content)) {
      count += list.limit
      if (++nodes > 12 || count > 120) throw badRequest('Too many embedded lists or stories')
      if (strict && list.morePageId && !pages.has(list.morePageId)) throw badRequest('Choose a published More destination')
      for (const slot of list.placements) {
        if (slot.kind !== 'page') continue
        const target = pages.get(slot.pageId)
        if (path.includes(slot.pageId) || path.length > 3 || !target) {
          if (strict) throw badRequest('Choose a published Page without circular or deep references')
          continue
        }
        walk(target, [...path, slot.pageId])
      }
    }
  }
  walk(root, [root.id])
  const assets = new Set<string>()
  if (assetIds.size) {
    const rows = await db.select({ id: asset.id }).from(asset).where(and(
      inArray(asset.id, [...assetIds]), eq(asset.status, 'ready'), eq(asset.kind, 'image')
    ))
    for (const { id } of rows) assets.add(id)
    if (strict && assets.size !== assetIds.size) throw badRequest('Choose a ready image for each banner')
  }

  const sources = new Map<string, Source>()
  if (keys.size) {
    const rows = await db.select({ key: schema.schemaKey, registry: schema.registryJson })
      .from(schema)
      .innerJoin(schemaActive, and(
        eq(schemaActive.schemaKey, schema.schemaKey), eq(schemaActive.activeVersion, schema.version),
        eq(schemaActive.status, 'active')
      ))
      .innerJoin(schemaRole, and(
        eq(schemaRole.schemaKey, schema.schemaKey), eq(schemaRole.roleKey, 'anonymous'), eq(schemaRole.canRead, true)
      )).where(inArray(schema.schemaKey, [...keys]))
    for (const row of rows) {
      if (row.registry) sources.set(row.key, { fields: JSON.parse(row.registry).fields, configs: [] })
    }
    const configs: Config[] = await db.select().from(searchConfig).where(and(
      inArray(searchConfig.schemaKey, [...keys]), eq(searchConfig.filterable, true),
      eq(searchConfig.kind, 'enum'), inArray(searchConfig.searchMode, ['exact', 'exact_set'])
    ))
    for (const config of configs) sources.get(config.schemaKey)?.configs.push(config)
  }
  const versions = await loadPublishedSchemaFieldsByKey(db, [...filtered], 'published')
  return { sources, versions, assets, pages }
}

type Resources = Awaited<ReturnType<typeof resources>>

function resolveSource(data: Resources, list: ContentList, publishing = false) {
  const key = list.schemaKey
  const source = data.sources.get(key)
  if (!source || data.versions.errorsBySchemaKey.has(key)) throw badRequest('Choose an active, publicly readable collection')
  const selections: Record<string, string[]> = Object.create(null)
  let empty = false
  const fields = list.filters.map(({ fieldId, values, variable, fallback }) => {
    const config = source.configs.find(c => c.fieldId === fieldId)
    const field = source.fields.find(f => f.fieldId === fieldId)
    if (!config || !field || field.kind !== 'enum' || config.fieldKey !== field.key
      || !field.enumValues?.length) {
      throw badRequest('Choose published filterable fields and valid options')
    }
    if (publishing && Array.isArray(fallback) && fallback.some(value => coerceSearchValue(field, value) !== value)) {
      throw badRequest('Choose valid default filter values')
    }
    if (!values.length || values.some(value => coerceSearchValue(field, value) !== value)) {
      if (!variable) throw badRequest('Choose published filterable fields and valid options')
      empty = true
    }
    assertPublishedFieldCompatibility({
      config, capability: 'filterable', publishedSchemas: data.versions.fieldsBySchemaKey.get(key) ?? []
    })
    selections[field.key] = values
    return field
  })
  const label = fields[0] ?? source.fields.find(f => f.kind === 'enum' && source.configs.some(c => c.fieldId === f.fieldId))
  return { label, empty, more: collectionHref(key, selections) }
}

export async function validatePageLists(db: Db, root: PageBody) {
  if (!contentLists(root.content).length) return
  const data = await resources(db, root, true)
  // Link-only targets have no body loaded. Check each distinct embedded
  // Page too, even if its placement currently falls beyond the last result.
  for (const body of [root, ...data.pages.values()]) {
    if (body.content == null) continue
    for (const list of contentLists(body.content)) resolveSource(data, list, true)
  }
}

const cursorShape = z.tuple([z.string(), z.enum(['next', 'prev']), z.number().int().safe(), z.string().min(1).max(128)])
type Cursor = z.infer<typeof cursorShape>
function parseCursor(url: URL, list: ContentList, scope: string) {
  const input = url.searchParams.getAll('list.' + list.id)
  if (!input.length || list.navigation !== 'pages') return
  try {
    if (input.length !== 1 || input[0]!.length > 512) throw new Error()
    const cursor = cursorShape.parse(JSON.parse(input[0]!))
    if (cursor[0] !== scope || !Number.isFinite(new Date(cursor[2]).getTime())) throw new Error()
    return cursor
  } catch {
    throw badRequest('Invalid Content List cursor')
  }
}

async function stories(db: Db, list: ContentList, labelId?: string, cursor?: Cursor) {
  const descending = (list.order === 'desc') !== (cursor?.[1] === 'prev')
  const order = descending ? desc : asc
  const cmp = descending ? lt : gt
  const conditions = list.filters.map(filter => inArray(listing.contentId,
    db.select({ id: search.contentId }).from(search).where(and(
      eq(search.projectionScope, 'published'), eq(search.fieldId, filter.fieldId),
      eq(search.dataType, 'text'), inArray(search.text, filter.values)
    ))
  ))
  const canonical = list.order === 'desc' ? desc : asc
  // Keep the same filtered prefix outside every cursor window, including
  // Previous. Applying OFFSET after the cursor would skip rows on every page.
  const eligible = db.$with('eligible').as(db.select({
    contentId: listing.contentId, title: listing.title, description: listing.description, image: listing.image,
    createdAt: listing.createdAt, path: publicRoute.path,
    excerpt: list.display === 'preview'
      ? sql<string | null>`case when ${listing.description} is null and json_type(${publicationRevision.contentJson}, '$.body') = 'object' then json_extract(${publicationRevision.contentJson}, '$.body') end`.as('excerpt')
      : sql<null>`null`.as('excerpt'),
    category: labelId
      ? sql<string | null>`(select text from content_search_data where content_id = ${listing.contentId}
      and projection_scope = 'published' and field_id = ${labelId})`.as('category')
      : sql<null>`null`.as('category')
  }).from(listing)
    .innerJoin(content, and(eq(content.id, listing.contentId), eq(content.schemaKey, listing.schemaKey)))
    .innerJoin(publicationRevision, and(eq(publicationRevision.id, content.publishedRevisionId),
      eq(publicationRevision.documentKind, 'content'), eq(publicationRevision.documentId, listing.contentId),
      eq(publicationRevision.schemaVersion, listing.schemaVersion)))
    .innerJoin(publicRoute, and(eq(publicRoute.documentId, listing.contentId),
      eq(publicRoute.documentKind, 'content'), eq(publicRoute.routeKind, 'canonical')))
    .where(and(
      eq(listing.schemaKey, list.schemaKey), eq(listing.projectionScope, 'published'),
      eq(listing.status, 'published'), ne(content.status, 'deleted'), ...conditions
    )))
  const excluded = cursor && list.skip
    ? db.select({ id: eligible.contentId }).from(eligible)
        .orderBy(canonical(eligible.createdAt), canonical(eligible.contentId)).limit(list.skip)
    : undefined
  const rows = await db.with(eligible).select().from(eligible).where(and(
    excluded ? notInArray(eligible.contentId, excluded) : undefined,
    cursor
      ? or(
          cmp(eligible.createdAt, new Date(cursor[2])),
          and(eq(eligible.createdAt, new Date(cursor[2])), cmp(eligible.contentId, cursor[3]))
        )
      : undefined
  )).orderBy(order(eligible.createdAt), order(eligible.contentId))
    .limit(list.display === 'preview' ? 1 : list.limit + 1).offset(cursor ? 0 : list.skip)
  return rows.map(({ excerpt, ...row }: Story & { excerpt: string | null }) => {
    if (typeof excerpt === 'string' && excerpt.startsWith('{')) {
      const body = JSON.parse(excerpt)
      if (body?.type === 'doc') row.description = normalizeText(extractRichText(body)).slice(0, 200)
    }
    return row
  })
}

export async function prepareLists(db: Db, root: PageBody, url: URL, preview = false, variables: PageVariables = pageVariables({}, url.searchParams)) {
  let data: Resources
  try {
    data = await resources(db, root, preview)
  } catch (error) {
    // A separately republished insert can push the enclosing Page over its
    // budget. Drop embeds on this request while preserving the Page's own feeds.
    if (preview || !(error instanceof Error) || !('statusCode' in error) || error.statusCode !== 400) throw error
    const content = contentLists(root.content).map(list => ({
      type: 'contentList', attrs: { ...list, placements: list.placements.filter(slot => slot.kind !== 'page') }
    }))
    data = await resources(db, { ...root, content: { type: 'doc', content } }, false)
  }
  // Each embedded publication is loaded once, even when multiple placements
  // reference it. Link-only destinations have no body to bind.
  for (const target of data.pages.values()) {
    if (target.content) target.content = bindPageDocument(target.content, variables)
  }
  const cache = new Map<string, Promise<Story[]>>()
  async function query(list: ContentList, embedded: boolean) {
    const { label, more, empty } = resolveSource(data, list)
    if (empty) return { items: [], previous: undefined, next: undefined, more: undefined }
    const { schemaKey, filters, limit, skip, order } = list
    const key = { schemaKey, filters, limit, skip, order, preview: list.display === 'preview' || undefined }
    const scope = createHash('sha256').update(JSON.stringify([root.id, list.id, key])).digest('hex').slice(0, 24)
    const cursor = embedded ? undefined : parseCursor(url, list, scope)
    const cacheKey = JSON.stringify([key, cursor])
    if (!cache.has(cacheKey)) cache.set(cacheKey, stories(db, list, label?.fieldId, cursor))
    const rows = await cache.get(cacheKey)!
    const hasMore = rows.length > limit
    const items = rows.slice(0, limit).map(row => ({
      ...row, category: label?.enumValues?.find(option => row.category === option.value)?.label
    }))
    const reverse = cursor?.[1] === 'prev'
    if (reverse) items.reverse()
    function link(direction: 'next' | 'prev') {
      if (embedded || list.navigation !== 'pages') return
      const forward = direction === 'next'
      const row = forward ? items.at(-1) : items[0]
      const href = new URL(url)
      const param = 'list.' + list.id
      if (!row && cursor && !forward) href.searchParams.delete(param)
      else if (row && (forward !== reverse ? hasMore : cursor)) {
        href.searchParams.set(param, JSON.stringify([scope, direction, row.createdAt.getTime(), row.contentId]))
      } else return
      return (href.search || '?') + '#feed-' + list.id
    }
    const target = list.morePageId && data.pages.get(list.morePageId)
    return {
      items, previous: link('prev'), next: link('next'),
      more: list.morePageId ? (target ? publicPathToHref(target.path) : undefined) : more
    }
  }
  function resetHref(list: ContentList) {
    const href = new URL(url)
    href.searchParams.delete('list.' + list.id)
    return (href.search || '?') + '#feed-' + list.id
  }
  return { ...data, query, resetHref }
}
