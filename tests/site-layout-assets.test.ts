import { eq, sql } from 'drizzle-orm'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { insertLayoutElement, layoutAssetIds, type LayoutDocument } from '../shared/site-layout'
import { siteTemplateSchema } from '../shared/site-template'
import { siteTemplates } from '../shared/site-templates'
import { publicationRevisionValues } from '../server/cms/publication'
import { asset, documentAssetRef, layoutReference, page, publicationRevision, schemaRole, settings } from '../server/db/schema'
import { assertAssetIsNotPublished, requireAssetDelivery } from '../server/utils/asset-delivery'
import { ensureBootstrapSchema, runMigrations, seedRoles } from '../server/utils/install'
import { availableLayoutAssets } from '../server/utils/layout-assets'
import {
  createLayout, deleteLayout, duplicateLayout, getLayout, LayoutValidationError, resolveLayoutProjection, updateLayout
} from '../server/utils/site-layouts'
import { createTestSqliteDb } from './fixtures/sqlite'

const state = vi.hoisted(() => ({ db: null as any }))
vi.mock('../server/db/db', () => ({ getDb: vi.fn(async () => state.db) }))
vi.mock('../server/utils/auth', () => ({
  getAuthSession: vi.fn(async () => null),
  requireAdmin: vi.fn(async () => ({ user: { id: 'admin' } }))
}))
vi.mock('../server/storage/assets', () => ({ deleteObject: vi.fn() }))
vi.mock('h3', async (importOriginal) => ({
  ...await importOriginal<typeof import('h3')>(),
  readBody: vi.fn(async () => ({}))
}))
vi.stubGlobal('defineEventHandler', (handler: (event: any) => Promise<any>) => handler)
afterAll(() => vi.unstubAllGlobals())

const event = { node: { res: { setHeader: vi.fn() } } } as any
let fixture: Awaited<ReturnType<typeof createTestSqliteDb>>
let db: typeof fixture.db
let beforeAssetDelete: (() => Promise<unknown>) | undefined

beforeEach(async () => {
  beforeAssetDelete = undefined
  fixture = await createTestSqliteDb({
    async onQueryStart({ sql }) {
      if (sql.startsWith('delete from "asset"')) await beforeAssetDelete?.()
    }
  })
  db = state.db = fixture.db
  await runMigrations(db)
  await db.insert(settings).values({
    scope: 'global', key: 'site.mode', value: JSON.stringify({ version: 1, enabled: true }), valueType: 'json', updatedAt: new Date()
  })
  for (const id of ['cover', 'sidebar', 'pending', 'file']) {
    await db.insert(asset).values({
      id, kind: id === 'file' ? 'file' : 'image', status: id === 'pending' ? 'uploading' : 'ready',
      mimeType: 'image/png', sizeBytes: 20, objectKey: id, createdAt: new Date()
    })
  }
})
afterEach(() => fixture.close())

function withImage(document: LayoutDocument, assetId = 'cover') {
  return insertLayoutElement(document, {
    id: 'feature', type: 'image', region: 'content', order: 1, props: { assetId, alt: 'Feature' }
  })
}

async function saveImage() {
  const created = await createLayout(event, { name: 'Magazine', presetKey: 'grid' }, null)
  const document = withImage(created.document!)
  for (const element of document.elements) {
    if (element.type === 'page-list' || element.type === 'table-of-contents') {
      element.props.intro = [{ type: 'image', props: { assetId: 'sidebar', alt: '' } }]
    }
  }
  return updateLayout(event, created.id, { document, revision: created.revision }, null)
}

async function assign(layoutId: string, ownerType: string, ownerId: string, slot: string) {
  await db.insert(layoutReference).values({
    layoutId, ownerType, ownerId, slot, label: 'Test', createdAt: new Date(), updatedAt: new Date()
  })
}

describe('Managed Layout images', () => {
  it('protects deduplicated references across save, duplicate, stale updates and deletion', async () => {
    const saved = await saveImage()
    expect(saved.document!.version).toBe(2)
    expect(await resolveLayoutProjection(event, saved.id)).toMatchObject({ version: 2, document: saved.document })
    expect(layoutAssetIds(saved.document!)).toEqual(['cover', 'sidebar'])
    const refs = () => db.select().from(documentAssetRef).where(eq(documentAssetRef.documentKind, 'layout'))
    expect(await refs()).toHaveLength(2)
    await expect(assertAssetIsNotPublished(db, 'sidebar')).rejects.toMatchObject({ statusCode: 409 })
    const copy = await duplicateLayout(event, saved.id, { name: 'Magazine copy' }, null)
    expect(await refs()).toHaveLength(4)
    const document = structuredClone(saved.document!)
    document.elements = document.elements.filter(element => element.type !== 'image')
    await expect(updateLayout(event, saved.id, { revision: 1, document }, null)).rejects.toMatchObject({ statusCode: 409 })
    expect(await refs()).toHaveLength(4)
    await updateLayout(event, saved.id, { revision: 2, document }, null)
    expect(await refs()).toHaveLength(3)
    await deleteLayout(event, copy.id, { revision: copy.revision }, null)
    await expect(assertAssetIsNotPublished(db, 'cover')).resolves.toBeUndefined()
    await expect(assertAssetIsNotPublished(db, 'sidebar')).rejects.toMatchObject({ statusCode: 409 })
    await deleteLayout(event, saved.id, { revision: 3 }, null)
    expect(await refs()).toEqual([])
  })

  it('rejects invalid media, private IDs in packages and missing images during a D1 save', async () => {
    const starter = siteTemplates[0]!
    expect(siteTemplateSchema.safeParse({ ...starter, layout: withImage(starter.layout) }).success).toBe(false)
    const created = await createLayout(event, { name: 'Book', presetKey: 'blank' }, null)
    for (const id of ['missing', 'pending', 'file']) {
      const document = withImage(created.document!, id)
      expect((await availableLayoutAssets(db, document)).size).toBe(0)
      await expect(updateLayout(event, created.id, { revision: 1, document }, null)).rejects.toBeInstanceOf(LayoutValidationError)
    }
    const batch = vi.fn(async (queries: Promise<unknown>[]) => {
      await db.delete(asset).where(eq(asset.id, 'cover'))
      await db.run(sql.raw('BEGIN IMMEDIATE'))
      try {
        for (const query of queries) await query
        await db.run(sql.raw('COMMIT'))
      } catch (error) {
        await db.run(sql.raw('ROLLBACK'))
        throw error
      }
    })
    state.db = new Proxy(db, { get: (target, key, receiver) => key === 'batch' ? batch : Reflect.get(target, key, receiver) })
    const worker = { context: { cloudflare: { env: { DB: {} } } } } as any
    const document = withImage(created.document!)
    await expect(updateLayout(worker, created.id, { revision: 1, document }, null)).rejects.toBeInstanceOf(LayoutValidationError)
    expect(batch).toHaveBeenCalledOnce()
    expect(await getLayout(event, created.id)).toMatchObject({ revision: 1, document: created.document })
    expect(await db.select().from(documentAssetRef)).toHaveLength(0)
  })

  it('authorizes anonymous delivery only for enabled, publicly assigned Layouts', async () => {
    const saved = await saveImage()
    const delivery = () => requireAssetDelivery(event, 'sidebar')
    await expect(delivery()).rejects.toMatchObject({ statusCode: 404 })
    await assign(saved.id, 'page', 'guide', 'working')
    await expect(delivery()).rejects.toMatchObject({ statusCode: 404 })
    await assign(saved.id, 'page', 'guide', 'published')
    await db.insert(page).values({
      id: 'guide', status: 'published', contentJson: '{}', publishedRevisionId: 'live', createdAt: new Date(), updatedAt: new Date()
    })
    await db.insert(publicationRevision).values(publicationRevisionValues({
      id: 'live', documentId: 'guide', documentKind: 'page', content: {}, layoutId: saved.id, createdAt: new Date()
    }))
    await expect(delivery()).resolves.toEqual({ isPublic: true })
    await db.update(page).set({ publishedRevisionId: null }).where(eq(page.id, 'guide'))
    await expect(delivery()).rejects.toMatchObject({ statusCode: 404 })
    await assign(saved.id, 'site', 'default', 'default')
    await expect(delivery()).resolves.toEqual({ isPublic: true })
    await db.delete(settings).where(eq(settings.key, 'site.mode'))
    await expect(delivery()).rejects.toMatchObject({ statusCode: 404 })
  })

  it('does not delete the storage object if a Layout starts using it after the preflight check', async () => {
    const { deleteObject } = await import('../server/storage/assets')
    const remove = (await import('../server/api/assets/[assetId]/delete.post')).default
    beforeAssetDelete = vi.fn(saveImage)
    await expect(remove({ context: { params: { assetId: 'cover' } } } as any))
      .rejects.toMatchObject({ statusCode: 409 })
    expect(beforeAssetDelete).toHaveBeenCalledOnce()
    expect(deleteObject).not.toHaveBeenCalled()
    expect(await db.select().from(asset).where(eq(asset.id, 'cover'))).toHaveLength(1)
  })

  it('keeps private Schema assignments and unrelated version slots out of public delivery', async () => {
    await seedRoles(db)
    await ensureBootstrapSchema(db, 'admin', event)
    const saved = await saveImage()
    const delivery = () => requireAssetDelivery(event, 'cover')
    await assign(saved.id, 'schema', 'article', 'published:9')
    await expect(delivery()).rejects.toMatchObject({ statusCode: 404 })
    await assign(saved.id, 'schema', 'article', 'published:1')
    await expect(delivery()).resolves.toEqual({ isPublic: true })
    await db.update(schemaRole).set({ canRead: false }).where(eq(schemaRole.roleKey, 'anonymous'))
    await expect(delivery()).rejects.toMatchObject({ statusCode: 404 })
  })
})
