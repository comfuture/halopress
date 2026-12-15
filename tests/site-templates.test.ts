import { eq, sql } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { siteTemplates } from '../shared/site-templates'
import { getActiveSchema } from '../server/cms/repo'
import { getPublishedPage } from '../server/cms/page-delivery'
import { resolvePublicRoute } from '../server/cms/public-routes'
import { content, layoutResource, page, schema, settings, siteMenuSet, schemaRole } from '../server/db/schema'
import { ensureBootstrapSchema, runMigrations, seedRoles } from '../server/utils/install'
import { listLayoutUsage } from '../server/utils/site-layouts'
import { activateTemplate, prepareTemplate, rollbackTemplate, templateStatus } from '../server/utils/site-templates'
import { createTestSqliteDb } from './fixtures/sqlite'

const local = { context: {} } as any
const worker = { context: { cloudflare: { env: { DB: {} } } } } as any
const [brand, blog, news] = siteTemplates
let fixture: Awaited<ReturnType<typeof createTestSqliteDb>>
let db: typeof fixture.db

beforeEach(async () => {
  fixture = await createTestSqliteDb()
  db = fixture.db
  await runMigrations(db)
  await seedRoles(db)
  await db.insert(settings).values({
    scope: 'global', key: 'site.mode', value: JSON.stringify({ version: 1, enabled: true }),
    valueType: 'json', updatedAt: new Date()
  })
})
afterEach(() => fixture.close())

function emulateD1(beforeBatch?: () => Promise<void>) {
  const batch = vi.fn(async (statements: any[]) => {
    await beforeBatch?.()
    await db.run(sql.raw('BEGIN IMMEDIATE'))
    try {
      for (const statement of statements) await statement
      await db.run(sql.raw('COMMIT'))
    } catch (error) {
      await db.run(sql.raw('ROLLBACK'))
      throw error
    }
  })
  const proxy = new Proxy(db, { get: (target, key, receiver) => key === 'batch' ? batch : Reflect.get(target, key, receiver) })
  return { proxy, batch }
}

describe('Site Template installation', () => {
  it.each(siteTemplates)('installs $id once with live Pages, local references and private sample drafts', async (template) => {
    await ensureBootstrapSchema(db, 'admin', local)
    const original = await getActiveSchema(db, 'article')
    const selection = { id: template.id, includeSamples: true }
    const { plan } = await prepareTemplate(db, template, selection)
    expect(plan.conflicts).toEqual([])
    expect(await db.select().from(page)).toHaveLength(0)
    const request = { ...selection, token: plan.token }
    const result = await activateTemplate(local, db, template, request, 'admin')
    const active = result.active!
    expect(active.id).toEqual(template.id)
    expect(await activateTemplate(local, db, template, request, 'admin')).toEqual(result)
    expect(await db.select().from(page)).toHaveLength(template.pages.length)
    expect(await db.select().from(content).where(eq(content.status, 'draft'))).toHaveLength(template.samples.length)
    expect((await getActiveSchema(db, 'article'))!.ast.fields[0]?.id).toBe(original!.ast.fields[0]?.id)
    const published = await getPublishedPage(db, active.homeId)
    expect(published.title).toEqual(template.pages.find(p => p.key === template.home)!.title)
    const layout = await db.select().from(layoutResource).where(eq(layoutResource.id, active.layoutId)).get()
    expect(layout?.documentJson).toContain(active.menuId)
    const menu = await db.select().from(siteMenuSet).where(eq(siteMenuSet.id, active.menuId)).get()
    if (template.id === 'news') {
      expect(menu?.documentJson).toContain(active.fieldIds.category)
      expect(JSON.stringify(published.content)).toContain(active.fieldIds.category)
      expect(await resolvePublicRoute(db, '/sports')).toMatchObject({ documentId: active.pageIds.sports })
    }
  })

  it('protects a standalone previous Layout only while it is a rollback target', async () => {
    const now = new Date()
    const id = 'previous'
    await db.insert(layoutResource).values({
      id, name: 'Previous', nameKey: id, createdAt: now, updatedAt: now,
      documentJson: JSON.stringify({ ...brand!.layout, layoutId: id, name: 'Previous' })
    })
    await db.insert(settings).values({
      scope: 'global', key: 'site.layout.default', valueType: 'json',
      value: JSON.stringify({ version: 1, layoutId: id }), updatedAt: now
    })
    const install = async (template: typeof siteTemplates[number]) => {
      const { plan } = await prepareTemplate(db, template, { id: template.id })
      return activateTemplate(local, db, template, { id: template.id, token: plan.token }, null)
    }
    const { active } = await install(brand!)
    expect(await listLayoutUsage(db, id)).toMatchObject([{ resourceId: 'template-rollback' }])
    await expect(db.delete(layoutResource).where(eq(layoutResource.id, id)).run()).rejects.toThrow()
    await rollbackTemplate(local, db, active!.token, null)
    expect(await listLayoutUsage(db, id)).toMatchObject([{ resourceId: 'default' }])
    await install(brand!)
    await install(blog!)
    expect(await listLayoutUsage(db, id)).toEqual([])
    await db.delete(layoutResource).where(eq(layoutResource.id, id))
  })

  it('supports a fourth package, normalized route remapping, switching, rollback and reactivation without overwriting edits', async () => {
    const fourth = { ...brand!, id: 'fourth' }
    const selection = { id: fourth.id, schemaKey: 'work', pagePaths: { studio: '/team' } }
    const { plan } = await prepareTemplate(db, fourth, selection)
    const first = await activateTemplate(local, db, fourth, { ...selection, token: plan.token }, null)
    const initial = first.active!
    expect(await resolvePublicRoute(db, '/team')).toMatchObject({ documentId: initial.pageIds.studio })
    const published = await getPublishedPage(db, initial.homeId)
    expect(JSON.stringify(published.content)).toContain('/team')
    expect(JSON.stringify(published.content)).toContain('"schemaKey":"work"')
    await db.update(page).set({ title: 'Working draft', status: 'draft', currentRevision: 2 }).where(eq(page.id, initial.homeId))
    const secondPlan = await prepareTemplate(db, blog!, { id: blog!.id })
    const second = await activateTemplate(local, db, blog!, { id: blog!.id, token: secondPlan.plan.token }, null)
    await expect(rollbackTemplate(local, db, initial.token, null)).rejects.toMatchObject({ statusCode: 409 })
    const restored = await rollbackTemplate(local, db, second.active!.token, null)
    expect(restored.active!.homeId).toBe(initial.homeId)
    expect(restored.canRollback).toBe(false)
    const again = await prepareTemplate(db, blog!, { id: blog!.id })
    const reused = await activateTemplate(local, db, blog!, { id: blog!.id, token: again.plan.token }, null)
    expect(reused.active!.homeId).toBe(second.active!.homeId)
    expect(await db.select().from(page).where(eq(page.id, initial.homeId)).get()).toMatchObject({ title: 'Working draft' })
  })

  it('rejects unknown capabilities, foreign resources and executable payloads', async () => {
    for (const extra of [
      { capabilities: ['code'] }, { home: 'unknown' }, { html: '<script>' },
      { layout: { ...brand!.layout, component: 'desk' } },
      { pages: [{ ...brand!.pages[0], content: { type: 'doc', attrs: { style: 'color:red' } } }] }
    ]) {
      await expect(prepareTemplate(db, { ...brand!, ...extra } as never, { id: brand!.id })).rejects.toMatchObject({ statusCode: 400 })
    }
  })

  it('does not grant read access to private collections or overwrite published routes', async () => {
    await ensureBootstrapSchema(db, 'admin', local)
    await db.update(schemaRole).set({ canRead: false }).where(eq(schemaRole.schemaKey, 'article'))
    const selection = { id: news!.id }
    const { plan } = await prepareTemplate(db, news!, selection)
    expect(plan.conflicts.join(' ')).toContain('anonymous')
    await expect(activateTemplate(local, db, news!, { ...selection, token: plan.token }, null)).rejects.toMatchObject({ statusCode: 409 })
    const other = await prepareTemplate(db, brand!, { id: brand!.id, pagePaths: { studio: '/article' } })
    expect(other.plan.conflicts.join(' ')).toContain('/article')
  })

  it('keeps existing stories and blocks a reused filter key with a different published identity', async () => {
    await ensureBootstrapSchema(db, 'admin', local)
    const stories = await db.select().from(content)
    const selection = { id: news!.id }
    const before = await prepareTemplate(db, news!, selection)
    expect(before.plan.conflicts).toEqual([])
    const original = await db.select().from(schema).where(eq(schema.schemaKey, 'article')).get()
    const registry = JSON.parse(original!.registryJson!)
    registry.fields.push({ fieldId: 'retired-topic', key: 'category', kind: 'enum' })
    await db.update(schema).set({ registryJson: JSON.stringify(registry) }).where(eq(schema.schemaKey, 'article'))
    const after = await prepareTemplate(db, news!, selection)
    expect(after.plan.conflicts.join(' ')).toContain('incompatible search fields')
    await expect(activateTemplate(local, db, news!, { ...selection, token: before.plan.token }, null)).rejects.toMatchObject({ statusCode: 409 })
    expect(await db.select().from(content)).toEqual(stories)
    expect((await getActiveSchema(db, 'article'))!.version).toBe(1)
  })

  it('fences a stale plan and rolls a losing D1 batch back before any activation writes', async () => {
    const { plan } = await prepareTemplate(db, brand!, { id: brand!.id })
    const { batch, proxy } = emulateD1(async () => {
      await db.insert(settings).values({ scope: 'global', key: 'site.layout.default', value: '{"version":1,"layoutId":null}', valueType: 'json', updatedAt: new Date() })
    })
    const input = { id: brand!.id, token: plan.token }
    await expect(activateTemplate(worker, proxy, brand!, input, null)).rejects.toMatchObject({ statusCode: 409 })
    expect(batch).toHaveBeenCalledOnce()
    expect((await templateStatus(db)).active).toBeNull()
    expect(await db.select().from(page)).toHaveLength(0)
    expect(await getActiveSchema(db, brand!.schema.key)).toBeNull()
    await expect(activateTemplate(local, db, brand!, input, null)).rejects.toMatchObject({ statusCode: 409 })
  })

  it('publishes a full installation and restores the previous assignment in one batch each', async () => {
    const { proxy, batch } = emulateD1()
    await ensureBootstrapSchema(db, 'admin', local)
    const selection = { id: news!.id, includeSamples: true, pagePaths: { sports: '' } }
    const { plan } = await prepareTemplate(proxy, news!, selection)
    const active = (await activateTemplate(worker, proxy, news!, { ...selection, token: plan.token }, 'admin')).active!
    expect(batch).toHaveBeenCalledOnce()
    expect(await resolvePublicRoute(db, '/sports')).toMatchObject({ documentId: active.pageIds.sports })
    expect(await resolvePublicRoute(db, '/article')).toMatchObject({ documentId: 'article' })
    expect(active.sampleIds).toHaveLength(news!.samples.length)
    await rollbackTemplate(worker, proxy, active.token, 'admin')
    expect(batch).toHaveBeenCalledTimes(2)
    expect(await templateStatus(db)).toEqual({ active: null, canRollback: false })
    expect(await resolvePublicRoute(db, '/sports')).toMatchObject({ documentId: active.pageIds.sports })
  })

  it('rejects disabled Site mode, invalid Page locations, and stale installed resource edits', async () => {
    const selection = { id: brand!.id }
    await expect(prepareTemplate(db, brand!, { ...selection, pagePaths: { studio: '/api/invalid' } })).rejects.toMatchObject({ statusCode: 400 })
    const fresh = await prepareTemplate(db, brand!, selection)
    const result = await activateTemplate(local, db, brand!, { ...selection, token: fresh.plan.token }, null)
    const saved = await prepareTemplate(db, brand!, selection)
    const { proxy } = emulateD1(async () => {
      await db.update(page).set({ currentRevision: 2 }).where(eq(page.id, result.active!.homeId))
    })
    await expect(activateTemplate(worker, proxy, brand!, { ...selection, token: saved.plan.token }, null)).rejects.toMatchObject({ statusCode: 409 })
    await db.delete(settings).where(eq(settings.key, 'site.mode'))
    await expect(prepareTemplate(db, brand!, selection)).rejects.toMatchObject({ statusCode: 403 })
  })
})
