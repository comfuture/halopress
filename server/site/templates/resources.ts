import { and, eq, exists, inArray, notExists, sql } from 'drizzle-orm'
import { legacyPagePath } from '../../../shared/public-routing'
import { layoutNameKey, serializeLayoutDocument } from '../../../shared/site-layout'
import { siteMenuNameKey } from '../../../shared/site-menu'
import type { TemplateInstallation, TemplatePlan } from '../../../shared/site-template'
import { syncContentProjections } from '../../cms/content-projections'
import { createInitialDocumentRevision } from '../../cms/document-revisions'
import { publicationRevisionValues } from '../../cms/publication'
import { publishCanonicalRoute } from '../../cms/public-routes'
import type { Db } from '../../db/db'
import { content, layoutResource, page, publicRoute, publicationRevision, schemaActive, schemaDraft, siteMenuSet } from '../../db/schema'
import { executeDbStatement, type DbStatement } from '../../db/transaction'
import { newId } from '../../utils/ids'
import { pageLayoutAssignmentOwner, syncLayoutAssignmentReference } from '../../utils/layout-assignments'
import { syncMenuReferences } from '../../utils/site-layouts'
import type { bindResources } from './package'
import type { prepareSchema } from './schema'

type Resources = ReturnType<typeof bindResources>

export async function checkAvailableResources(db: Db, plan: TemplatePlan, resources: Resources) {
  const { layout, pages } = resources
  const paths = ['/' + plan.schemaKey, ...pages.map(p => p.path)]
  if (new Set(paths).size !== paths.length) plan.conflicts.push('Choose a distinct address for each Page and collection.')
  const pageKeys = pages.map(p => p.path.slice(1))
  const [menuName, layoutName, claims, activeKeys, draftKeys] = await Promise.all([
    db.select().from(siteMenuSet).where(eq(siteMenuSet.nameKey, siteMenuNameKey(layout.name))).get(),
    db.select().from(layoutResource).where(eq(layoutResource.nameKey, layoutNameKey(layout.name))).get(),
    db.select().from(publicRoute).where(inArray(publicRoute.path, paths)),
    db.select({ key: schemaActive.schemaKey }).from(schemaActive).where(inArray(schemaActive.schemaKey, pageKeys)),
    db.select({ key: schemaDraft.schemaKey }).from(schemaDraft).where(inArray(schemaDraft.schemaKey, pageKeys))
  ])
  // Bootstrap and unpublished Schemas may exist before their first route claim.
  for (const key of new Set<string>([...activeKeys, ...draftKeys].map(row => row.key))) {
    if (!claims.some((claim: typeof publicRoute.$inferSelect) => claim.path === '/' + key)) {
      plan.conflicts.push('/' + key + ' belongs to a Schema. Choose another address.')
    }
  }
  if (menuName || layoutName) plan.conflicts.push(`A Layout or Menu named “${layout.name}” already exists. Rename it to keep both.`)
  for (const row of claims) {
    if (row.documentKind === 'schema' && row.documentId === plan.schemaKey && row.routeKind === 'canonical' && row.path === paths[0]) continue
    plan.conflicts.push(`${row.path} is already claimed. Choose another address.`)
  }
  const guard = and(
    notExists(db.select({ one: sql`1` }).from(schemaActive).where(inArray(schemaActive.schemaKey, pageKeys))),
    notExists(db.select({ one: sql`1` }).from(schemaDraft).where(inArray(schemaDraft.schemaKey, pageKeys)))
  )
  return { guard, revisions: null }
}

export async function checkSavedResources(db: Db, plan: TemplatePlan, saved: TemplateInstallation) {
  const [menu, layout, pages] = await Promise.all([
    db.select().from(siteMenuSet).where(eq(siteMenuSet.id, saved.menuId)).get(),
    db.select().from(layoutResource).where(eq(layoutResource.id, saved.layoutId)).get(),
    db.select({ id: page.id, title: page.title, revision: page.currentRevision, status: page.status, route: publicRoute.path, published: page.publishedRevisionId })
      .from(page).leftJoin(publicRoute, and(
        eq(publicRoute.documentId, page.id), eq(publicRoute.documentKind, 'page'), eq(publicRoute.routeKind, 'canonical')
      )).where(inArray(page.id, Object.values(saved.pageIds))).orderBy(page.id)
  ])
  if (!menu || !layout) plan.conflicts.push('The installed Menu or Layout was deleted. Restore it before switching.')
  for (const entry of plan.pages) {
    const row = pages.find((p: { id: string }) => p.id === saved.pageIds[entry.key])
    if (!row?.published || row.status === 'deleted' || !row.route) plan.conflicts.push(`Restore and publish the installed Page “${entry.title}” before switching.`)
    else {
      entry.path = row.route
      entry.title = row.title || entry.title
    }
  }
  const revisions = { menu: menu?.documentJson, layout: layout?.currentRevision, pages }
  if (!layout || !menu || plan.conflicts.length) return { revisions }
  const guard = and(
    exists(db.select({ one: sql`1` }).from(siteMenuSet).where(and(
      eq(siteMenuSet.id, saved.menuId), eq(siteMenuSet.documentJson, menu.documentJson)
    ))),
    exists(db.select({ one: sql`1` }).from(layoutResource).where(and(
      eq(layoutResource.id, saved.layoutId), eq(layoutResource.currentRevision, layout.currentRevision)
    ))),
    ...pages.map((row: { id: string, revision: number, published: string, status: string }) => exists(
      db.select({ one: sql`1` }).from(page).where(and(
        eq(page.id, row.id), eq(page.status, row.status), eq(page.currentRevision, row.revision), eq(page.publishedRevisionId, row.published)
      ))
    ))
  )
  return { guard, revisions }
}

type Transaction = { tx: Db, statements?: DbStatement[], actorId: string | null, now: Date }

export async function createSiteResources(
  { tx, statements, actorId, now }: Transaction,
  installation: TemplateInstallation,
  { layout, pages, menu }: Resources
) {
  const { layoutId, menuId } = installation
  const common = { createdAt: now, updatedAt: now, createdBy: actorId, updatedBy: actorId }
  await executeDbStatement(tx.insert(siteMenuSet).values({
    ...common, id: menuId, name: layout.name, nameKey: siteMenuNameKey(layout.name),
    documentJson: JSON.stringify(menu)
  }), statements)
  await executeDbStatement(tx.insert(layoutResource).values({
    ...common, id: layoutId, name: layout.name, nameKey: layoutNameKey(layout.name),
    documentJson: serializeLayoutDocument(layout)
  }), statements)
  await createInitialDocumentRevision({
    tx, statements, documentKind: 'layout', documentId: layoutId,
    state: { snapshot: layout, status: 'active', title: layout.name }, actorId, createdAt: now
  })
  await syncMenuReferences(tx, statements, layout, now)
  for (const entry of pages) {
    const { id, title } = entry
    const revision = publicationRevisionValues({
      id: newId(), documentKind: 'page', documentId: id, title, content: entry.content,
      layoutId, createdBy: actorId, createdAt: now
    })
    await executeDbStatement(tx.insert(page).values({
      ...common, id, title, status: 'published', layoutId, contentJson: revision.contentJson,
      publicPath: entry.path, publishedRevisionId: revision.id, firstPublishedAt: now,
      publishedAt: now, publishedBy: actorId, transitionAt: now, transitionBy: actorId
    }), statements)
    await executeDbStatement(tx.insert(publicationRevision).values(revision), statements)
    await createInitialDocumentRevision({
      tx, statements, documentKind: 'page', documentId: id,
      state: { snapshot: entry.content, status: 'published', title }, actorId, createdAt: now
    })
    for (const slot of ['working', 'published'] as const) {
      await syncLayoutAssignmentReference({ db: tx, statements, owner: pageLayoutAssignmentOwner(id, slot, title), layoutId, now })
    }
    await publishCanonicalRoute({
      db: tx, statements, documentKind: 'page', documentId: id, path: entry.path, legacyPath: legacyPagePath(id), now, seo: null
    })
  }
}

export async function createSampleDrafts(
  { tx, statements, actorId, now }: Transaction,
  installation: TemplateInstallation,
  schema: Awaited<ReturnType<typeof prepareSchema>>,
  samples: Resources['samples']
) {
  const { schemaKey } = installation
  for (const snapshot of samples) {
    const id = newId()
    const record = { schemaKey, schemaVersion: schema.version, status: 'draft', createdAt: now, updatedAt: now }
    await executeDbStatement(tx.insert(content).values({
      ...record, id, contentJson: JSON.stringify(snapshot), createdBy: actorId, updatedBy: actorId
    }), statements)
    await createInitialDocumentRevision({
      tx, statements, documentKind: 'content', documentId: id, schemaKey,
      state: { snapshot, status: record.status, schemaVersion: schema.version }, actorId, createdAt: now
    })
    await syncContentProjections({
      ...record, db: tx, statements, registry: schema.compiled.registry,
      content: snapshot, contentId: id, projectionScope: 'working'
    })
    installation.sampleIds.push(id)
  }
}
