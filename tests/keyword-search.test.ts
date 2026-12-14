import { and, eq, sql } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { listPublishedCollection, parseKeywordRequest, searchPublishedContent } from '../server/cms/keyword-search'
import { parseCollectionQuery } from '../shared/collection-filters'
import { getContentSchema } from '../server/cms/content-schema'
import { validateContentJson } from '../server/cms/content-validation'
import { publishContentWorking, saveContentWorking, unpublishContent } from '../server/cms/content-publication'
import { compileSchemaAst } from '../server/cms/compiler'
import type { SchemaAst } from '../server/cms/types'
import { content, publicationRevision, schema, schemaActive, schemaRole, searchConfig } from '../server/db/schema'
import { runMigrations, seedRoles } from '../server/utils/install'
import { createTestSqliteDb } from './fixtures/sqlite'

vi.mock('../server/db/db', () => ({ getDb: async () => fixture.db }))
vi.mock('#auth', () => ({ getToken: vi.fn() }))
const event = { context: {} } as any
const now = new Date('2026-10-23T00:00:00Z')
const ast: SchemaAst = {
  schemaKey: 'article', title: 'Articles',
  fields: [
    { id: 'title', key: 'title', kind: 'string', required: true },
    { id: 'summary', key: 'summary', kind: 'text' },
    ...['topic', 'region'].map(key => ({
      id: 'id-' + key, key, kind: 'enum' as const,
      enumValues: (key === 'topic' ? ['foo', 'bar', 'other'] : ['seoul', 'busan']).map(value => ({ label: value, value })),
      search: { mode: 'exact_set' as const, filterable: true }
    })),
    { id: 'rating', key: 'rating', kind: 'integer', search: { mode: 'range', filterable: true } }
  ],
  listing: { titleFieldKey: 'title', descriptionFieldKey: 'summary' }
}
const v1 = compileSchemaAst(ast, 1)
let fixture: Awaited<ReturnType<typeof createTestSqliteDb>>

async function seedSchema(key = 'article', readable = true) {
  await fixture.db.insert(schema).values({ schemaKey: key, version: 1, title: 'Articles', astJson: JSON.stringify({ ...ast, schemaKey: key }), jsonSchema: JSON.stringify(v1.jsonSchema), registryJson: JSON.stringify({ ...v1.registry, schemaKey: key }), createdAt: now })
  await fixture.db.insert(schemaActive).values({ schemaKey: key, activeVersion: 1, updatedAt: now })
  await fixture.db.insert(schemaRole).values({ schemaKey: key, roleKey: 'anonymous', canRead: readable })
  await fixture.db.insert(searchConfig).values({ schemaKey: key, fieldId: 'rating', fieldKey: 'rating', kind: 'integer', searchMode: 'range', filterable: true })
}
async function article(id: string, title: string, key = 'article', fields: Record<string, string> = {}) {
  await fixture.db.insert(content).values({ id, schemaKey: key, schemaVersion: 1, status: 'draft', contentJson: '{}', createdAt: now, updatedAt: now })
  const existing = await fixture.db.select().from(content).where(eq(content.id, id)).get()
  await publishContentWorking({ event, db: fixture.db, existing, schemaKey: key, active: { version: 1, registry: { ...v1.registry, schemaKey: key } }, content: { title, ...fields, summary: '서울에서 전하는 소식', rating: 3 }, actorId: null, expectedRevision: existing!.currentRevision })
}
async function search(query: string, extra: Record<string, unknown> = {}, roleKey = 'anonymous') {
  return searchPublishedContent(fixture.raw, parseKeywordRequest({ contractVersion: 2, query, ...extra }), { roleKey, admin: roleKey === 'admin' })
}

beforeEach(async () => {
  fixture = await createTestSqliteDb()
  await runMigrations(fixture.db)
  await seedRoles(fixture.db)
  await seedSchema()
})
afterEach(() => fixture.close())

describe('core publication and direct keyword delivery', () => {
  it('keeps a v1 article editable and publishable after an incompatible v2 is activated', async () => {
    await article('legacy', 'Old contract')
    const astV2: SchemaAst = { ...ast, fields: [{ id: 'headline', key: 'headline', kind: 'string', required: true }] }
    const v2 = compileSchemaAst(astV2, 2)
    await fixture.db.insert(schema).values({ schemaKey: 'article', version: 2, title: ast.title, astJson: JSON.stringify(astV2), jsonSchema: JSON.stringify(v2.jsonSchema), registryJson: JSON.stringify(v2.registry), createdAt: now })
    await fixture.db.update(schemaActive).set({ activeVersion: 2 }).where(eq(schemaActive.schemaKey, 'article'))
    const contract = await getContentSchema(fixture.db, 'article', 1)
    expect(contract.version).toBe(1)
    const value = validateContentJson(contract.jsonSchema, { title: 'Updated old article' })
    let row = await fixture.db.select().from(content).where(eq(content.id, 'legacy')).get()
    await saveContentWorking({ event, db: fixture.db, existing: row, schemaKey: 'article', active: contract, content: value, actorId: null, expectedRevision: row!.currentRevision })
    row = await fixture.db.select().from(content).where(eq(content.id, 'legacy')).get()
    expect(row!.schemaVersion).toBe(1)
    await publishContentWorking({ event, db: fixture.db, existing: row, schemaKey: 'article', active: contract, content: value, actorId: null, expectedRevision: row!.currentRevision })
    expect((await search('Updated')).items).toMatchObject([{ id: 'legacy', schemaVersion: 1 }])
    const revisions = await fixture.db.select().from(publicationRevision)
    expect(revisions).toHaveLength(2)
    expect(revisions.map(revision => revision.schemaVersion)).toEqual([1, 1])
  })

  it('searches a publication immediately and never exposes its later working draft', async () => {
    await article('live', 'Published story')
    const row = await fixture.db.select().from(content).where(eq(content.id, 'live')).get()
    await saveContentWorking({ event, db: fixture.db, existing: row, schemaKey: 'article', active: { version: 1, registry: v1.registry }, content: { title: 'Secret draft' }, actorId: null, expectedRevision: row!.currentRevision })
    expect((await search('Published')).items.map(item => item.id)).toEqual(['live'])
    expect((await search('Secret')).items).toEqual([])
    expect((await search('서울')).items.map(item => item.id)).toEqual(['live'])
  })

  it('hides private and inactive collections and unpublishes immediately', async () => {
    await seedSchema('private', false)
    await article('hidden', 'Hidden story', 'private')
    await article('visible', 'Visible story')
    expect((await search('story')).items.map(item => item.id)).toEqual(['visible'])
    expect((await search('Hidden', {}, 'admin')).items.map(item => item.id)).toEqual(['hidden'])
    const row = await fixture.db.select().from(content).where(eq(content.id, 'visible')).get()
    await unpublishContent({ event, db: fixture.db, existing: row, actorId: null, expectedRevision: row!.currentRevision })
    expect((await search('Visible')).items).toEqual([])
    await fixture.db.update(schemaActive).set({ status: 'inactive' }).where(eq(schemaActive.schemaKey, 'private'))
    expect((await search('Hidden', {}, 'admin')).items).toEqual([])
  })

  it('paginates equal timestamps without duplicates or missing articles', async () => {
    for (const id of ['a', 'b', 'c']) await article(id, `Story ${id}`)
    await fixture.db.run(sql`UPDATE content_listing SET updated_at = 100 WHERE projection_scope = 'published'`)
    const first = await search('Story', { limit: 2 })
    const second = await search('Story', { limit: 2, cursor: first.nextCursor })
    expect([...first.items, ...second.items].map(item => item.id)).toEqual(['c', 'b', 'a'])
    expect(second.nextCursor).toBeNull()
  })

  it('intersects published field sets before pagination and scopes cursors to normalized filters and search', async () => {
    for (const key of ['topic', 'region']) {
      await fixture.db.insert(searchConfig).values({
        schemaKey: 'article', fieldId: 'id-' + key, fieldKey: key, kind: 'enum', searchMode: 'exact_set', filterable: true
      })
    }
    await article('a', 'First story', 'article', { topic: 'foo', region: 'seoul' })
    await article('b', 'Second story', 'article', { topic: 'bar', region: 'seoul' })
    await article('c', 'Third story', 'article', { topic: 'other', region: 'seoul' })
    await article('d', 'Fourth story', 'article', { topic: 'foo', region: 'busan' })
    await article('e', 'Unclassified story')
    await fixture.db.run(sql`UPDATE content_listing SET updated_at = 100 WHERE projection_scope = 'published'`)
    const selected = 'topic=foo&topic=bar&region=seoul'
    const list = (params: string, query = '', cursor: string | null = null, limit = 10, order: 'asc' | 'desc' = 'desc') => {
      const { filters } = parseCollectionQuery(v1.registry.fields, new URLSearchParams(params))
      return listPublishedCollection(fixture.raw, parseKeywordRequest({
        contractVersion: 2, schemaKeys: ['article'], filters, query, cursor, limit
      }), order)
    }
    expect((await list('')).items).toHaveLength(5)
    expect((await list('topic=foo')).items.map(item => item.id)).toEqual(['d', 'a'])
    expect((await list(selected)).items.map(item => item.id)).toEqual(['b', 'a'])
    expect((await list(selected, 'First')).items.map(item => item.id)).toEqual(['a'])
    expect((await list(selected, '', null, 10, 'asc')).items.map(item => item.id)).toEqual(['a', 'b'])
    const first = await list(selected, 'story', null, 1)
    const second = await list('region=seoul&topic=bar&topic=foo&topic=foo', 'story', first.nextCursor, 1)
    expect(first.items[0]?.id).toBe('b')
    expect(second.items[0]?.id).toBe('a')
    expect(second.nextCursor).toBeNull()
    expect(await list(selected, 'story', second.previousCursor, 1)).toEqual(first)
    await expect(list('topic=foo', 'story', first.nextCursor, 1)).rejects.toMatchObject({ statusCode: 400 })
    await expect(list(selected, '', first.nextCursor, 1)).rejects.toMatchObject({ statusCode: 400 })
    await fixture.db.update(schemaRole).set({ canRead: false }).where(eq(schemaRole.roleKey, 'anonymous'))
    expect((await list(selected)).items).toEqual([])
  })

  it('applies typed filters to the published projection using enabled stable field IDs', async () => {
    await article('rated', 'Rated story')
    expect((await search('Rated', { filters: [{ fieldId: 'rating', op: 'range', min: 2, max: 4 }] })).items).toHaveLength(1)
    expect((await search('Rated', { filters: [{ fieldId: 'rating', op: 'exact', value: 9 }] })).items).toHaveLength(0)
    await fixture.db.update(searchConfig).set({ filterable: false }).where(and(eq(searchConfig.schemaKey, 'article'), eq(searchConfig.fieldId, 'rating')))
    expect((await search('Rated', { filters: [{ fieldId: 'rating', op: 'exact', value: 3 }] })).items).toHaveLength(0)
  })


  it('serves an anonymous-only homepage from publication snapshots, with or without a staff session', async () => {
    await seedSchema('private', false)
    await article('private-home', 'Private homepage story', 'private')
    await article('public-home', 'Published homepage story')
    const row = await fixture.db.select().from(content).where(eq(content.id, 'public-home')).get()
    await saveContentWorking({ event, db: fixture.db, existing: row, schemaKey: 'article', active: { version: 1, registry: v1.registry }, content: { title: 'Unpublished homepage edit' }, actorId: null, expectedRevision: row!.currentRevision })
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    try {
      const { default: home } = await import('../server/api/delivery/home.get')
      const response = await (home as any)({ context: {}, node: { res: { setHeader: vi.fn() } } })
      expect(response.schemas.map((item: any) => item.schemaKey)).toEqual(['article'])
      expect(response.items.map((item: any) => item.title)).toEqual(['Published homepage story'])
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('treats SQL and LIKE syntax as literal input and bounds requests', async () => {
    await article('literal', '100% _ coverage')
    expect((await search('% _')).items.map(item => item.id)).toEqual(['literal'])
    expect((await search('\' OR 1=1 --')).items).toEqual([])
    expect(() => parseKeywordRequest({ contractVersion: 2, query: 'x', limit: -1 })).toThrow()
    expect(() => parseKeywordRequest({ contractVersion: 1, query: 'x' })).toThrow()
    await expect(search('x', { cursor: 'invalid' })).rejects.toMatchObject({ statusCode: 400 })
    await expect(search('a b c d e f g h i')).rejects.toMatchObject({ statusCode: 400 })
  })
})
