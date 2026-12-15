import { createHash } from 'node:crypto'
import { z } from 'zod'
import { KEYWORD_SEARCH_CONTRACT_VERSION, KEYWORD_SEARCH_MAX_FILTERS } from '../../shared/keyword-search'
import type { KeywordSearchRequest, KeywordSearchResponse } from '../../shared/keyword-search'
import { publicPathToHref } from '../../shared/public-routing'
import { badRequest } from '../utils/http'

const scalar = z.union([z.string().max(256), z.number().finite()])
const fieldId = z.string().min(1).max(128)
const filter = z.discriminatedUnion('op', [
  z.object({ fieldId, op: z.literal('exact'), value: scalar }),
  z.object({ fieldId, op: z.literal('exact_set'), values: z.array(scalar).min(1).max(10) }),
  z.object({ fieldId, op: z.literal('range'), min: z.number().finite().optional(), max: z.number().finite().optional() })
    .refine(value => value.min !== undefined || value.max !== undefined)
    .refine(value => value.min === undefined || value.max === undefined || value.min <= value.max)
])
const requestSchema = z.object({
  contractVersion: z.literal(KEYWORD_SEARCH_CONTRACT_VERSION),
  query: z.string().max(256).transform(value => value.normalize('NFC').replace(/\s+/gu, ' ').trim()),
  operator: z.enum(['all', 'any']).default('all'),
  schemaKeys: z.array(z.string().min(1).max(128)).max(20).default([]),
  filters: z.array(filter).max(KEYWORD_SEARCH_MAX_FILTERS).default([]),
  limit: z.number().int().min(1).max(50).default(12),
  cursor: z.string().max(512).nullable().default(null)
}).strict()

export function parseKeywordRequest(value: unknown): KeywordSearchRequest {
  return requestSchema.parse(value)
}

export type KeywordSearchDatabase = {
  prepare(query: string): {
    bind(...values: unknown[]): {
      all<T>(): Promise<{ results?: T[] }>
    }
  }
}

/** Search the published projection committed by publication itself. No index jobs. */
export async function searchPublishedContent(
  db: KeywordSearchDatabase,
  request: KeywordSearchRequest,
  access: { roleKey: string, admin: boolean }
): Promise<KeywordSearchResponse> {
  if (!request.query.trim()) return { contractVersion: 2, items: [], nextCursor: null }
  const { items, nextCursor } = await queryPublishedRows(db, request, access)
  return {
    contractVersion: 2,
    items: items.map(({ updatedAt: _updatedAt, ...item }) => item),
    nextCursor
  }
}

// The public collection shares the published projection and term/filter predicates.
// Pagination is bidirectional and scoped to the exact normalized selection.
export async function listPublishedCollection(
  db: KeywordSearchDatabase, request: KeywordSearchRequest, order: 'asc' | 'desc'
) {
  const scope = createHash('sha256').update(JSON.stringify({ ...request, cursor: null, order })).digest('hex')
  return queryPublishedRows(db, request, { admin: false, roleKey: 'anonymous' }, { scope, order })
}

async function queryPublishedRows(
  db: KeywordSearchDatabase,
  request: KeywordSearchRequest,
  access: { roleKey: string, admin: boolean },
  collection?: { scope: string, order: 'asc' | 'desc' }
) {
  const terms = [...new Set(request.query.split(' ').filter(Boolean))]
  if (terms.length > 8) throw badRequest('Use at most 8 search terms')
  const params: unknown[] = [access.admin ? 1 : 0, access.roleKey]
  const where = [
    'listing.projection_scope = \'published\'',
    'listing.status = \'published\'',
    'active.status = \'active\'',
    `(? = 1 OR EXISTS (
      SELECT 1 FROM schema_role gate
      WHERE gate.schema_key = listing.schema_key AND gate.role_key = ?
        AND (gate.can_read = 1 OR gate.can_write = 1 OR gate.can_publish = 1
          OR gate.can_archive = 1 OR gate.can_delete = 1 OR gate.can_admin = 1)
    ))`
  ]
  if (request.schemaKeys.length) {
    where.push(`listing.schema_key IN (${request.schemaKeys.map(() => '?').join(',')})`)
    params.push(...request.schemaKeys)
  }
  if (collection && request.schemaKeys[0] === 'p') {
    where.push('NOT EXISTS (SELECT 1 FROM page WHERE page.id = listing.content_id)')
  }
  if (collection) where.push('published.schema_version = listing.schema_version')
  if (collection) where.push('document.status != \'deleted\' AND document.schema_key = listing.schema_key')
  if (terms.length) where.push(`(${terms.map(() => 'instr(lower(coalesce(listing.title, \'\') || \' \' || coalesce(listing.description, \'\')), lower(?)) > 0').join(request.operator === 'any' ? ' OR ' : ' AND ')})`)
  params.push(...terms)
  for (const filter of request.filters) {
    // Configuration and data use stable field IDs. A disabled/deleted field
    // cannot be searched just because an old projection still exists.
    const conditions = [
      'config.schema_key = listing.schema_key',
      'config.field_id = ?',
      'config.filterable = 1',
      'config.search_mode != \'off\'',
      'data.field_id = config.field_id',
      'data.content_id = listing.content_id',
      'data.projection_scope = \'published\'',
      `EXISTS (SELECT 1 FROM schema version, json_each(version.registry_json, '$.fields') field
        WHERE version.schema_key = listing.schema_key AND version.version = listing.schema_version
          AND json_extract(field.value, '$.fieldId') = config.field_id
          AND json_extract(field.value, '$.kind') = config.kind)`
    ]
    params.push(filter.fieldId)
    const column = 'CASE WHEN data.data_type = \'text\' THEN data.text ELSE data.value END'
    if (filter.op === 'exact') {
      conditions.push(`${column} = ?`)
      params.push(filter.value)
    } else if (filter.op === 'exact_set') {
      conditions.push(`${column} IN (${filter.values.map(() => '?').join(',')})`)
      params.push(...filter.values)
    } else {
      conditions.push('config.search_mode = \'range\'')
      if (filter.min !== undefined) {
        conditions.push(`${column} >= ?`)
        params.push(filter.min)
      }
      if (filter.max !== undefined) {
        conditions.push(`${column} <= ?`)
        params.push(filter.max)
      }
    }
    where.push(`EXISTS (SELECT 1 FROM search_config config JOIN content_search_data data ON ${conditions.join(' AND ')})`)
  }
  let reverse = false
  if (request.cursor) {
    let cursor: unknown
    try {
      cursor = JSON.parse(request.cursor)
    } catch {
      throw badRequest('Invalid search cursor')
    }
    if (!Array.isArray(cursor) || cursor.length !== (collection ? 4 : 2) || !Number.isSafeInteger(cursor[0]) || typeof cursor[1] !== 'string' || !cursor[1] || cursor[1].length > 128) {
      throw badRequest('Invalid search cursor')
    }
    if (collection) {
      if (cursor[2] !== collection.scope || typeof cursor[3] !== 'boolean') throw badRequest('Cursor belongs to another collection')
      reverse = cursor[3]
    }
    const op = (collection?.order === 'asc') !== reverse ? '>' : '<'
    where.push(`(listing.updated_at ${op} ? OR (listing.updated_at = ? AND listing.content_id ${op} ?))`)
    params.push(cursor[0], cursor[0], cursor[1])
  }
  const direction = (collection?.order === 'asc') !== reverse ? 'ASC' : 'DESC'
  params.push(request.limit + 1)
  const { results = [] } = await db.prepare(`
    SELECT listing.content_id AS id, listing.schema_key AS schemaKey,
      listing.schema_version AS schemaVersion, listing.title, listing.description,
      listing.image, route.path AS publicPath, listing.updated_at AS updatedAt
    FROM content_listing listing
    JOIN schema_active active ON active.schema_key = listing.schema_key
    JOIN content document ON document.id = listing.content_id
    JOIN publication_revision published ON published.id = document.published_revision_id
      AND published.document_kind = 'content' AND published.document_id = document.id
    LEFT JOIN public_route route ON route.document_kind = 'content'
      AND route.document_id = listing.content_id AND route.route_kind = 'canonical'
    WHERE ${where.join(' AND ')}
    ORDER BY listing.updated_at ${direction}, listing.content_id ${direction}
    LIMIT ?
  `).bind(...params).all<{
    id: string, schemaKey: string, schemaVersion: number, title: string | null,
    description: string | null, image: string | null, publicPath: string | null, updatedAt: number
  }>()
  const rows = results.slice(0, request.limit)
  if (reverse) rows.reverse()
  function cursorFor(row: typeof rows[number] | undefined, previous: boolean) {
    if (!row) return null
    const available = previous === reverse ? results.length > request.limit : Boolean(request.cursor)
    if (!available) return null
    return JSON.stringify(collection
      ? [row.updatedAt, row.id, collection.scope, previous]
      : [row.updatedAt, row.id])
  }
  return {
    items: rows.map(({ publicPath, ...item }) => ({
      ...item,
      to: (collection && publicPath ? publicPathToHref(publicPath) : publicPath) ?? `/${encodeURIComponent(item.schemaKey)}/${encodeURIComponent(item.id)}`
    })),
    nextCursor: cursorFor(rows.at(-1), false),
    previousCursor: cursorFor(rows[0], true)
  }
}
