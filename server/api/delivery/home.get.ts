import { and, desc, eq, or } from 'drizzle-orm'
import { publishedHome } from '../../site/home'
import { listActiveSchemas } from '../../cms/repo'
import { getDb } from '../../db/db'
import { content, contentListing, publicationRevision, publicRoute, schemaActive, schemaRole } from '../../db/schema'
import { applyLifecyclePublicDeliveryHeaders } from '../../utils/delivery-policy'
import { resolvePublicLayoutRendering } from '../../utils/layout-rendering'

export default defineEventHandler(async (event) => {
  const db = await getDb(event)
  // The public homepage has the same anonymous contract for every visitor.
  const active = await listActiveSchemas(db, { roleKey: 'anonymous' })
  const schemas: Array<{ schemaKey: string, title: string, activeVersion: number }> = active.map(({ schemaKey, title, activeVersion }: { schemaKey: string, title: string, activeVersion: number }) => ({ schemaKey, title, activeVersion }))
  const items = await db.select({
    id: contentListing.contentId,
    schemaKey: contentListing.schemaKey,
    schemaVersion: contentListing.schemaVersion,
    title: contentListing.title,
    description: contentListing.description,
    image: contentListing.image,
    updatedAt: contentListing.updatedAt,
    publicPath: publicRoute.path
  }).from(contentListing)
    .innerJoin(schemaActive, and(eq(schemaActive.schemaKey, contentListing.schemaKey), eq(schemaActive.status, 'active')))
    .innerJoin(schemaRole, and(eq(schemaRole.schemaKey, contentListing.schemaKey), eq(schemaRole.roleKey, 'anonymous')))
    .innerJoin(content, eq(content.id, contentListing.contentId))
    .innerJoin(publicationRevision, and(
      eq(publicationRevision.id, content.publishedRevisionId),
      eq(publicationRevision.documentKind, 'content'),
      eq(publicationRevision.documentId, content.id)
    ))
    .leftJoin(publicRoute, and(
      eq(publicRoute.documentId, contentListing.contentId),
      eq(publicRoute.documentKind, 'content'),
      eq(publicRoute.routeKind, 'canonical')
    ))
    .where(and(
      or(schemaRole.canRead, schemaRole.canWrite, schemaRole.canPublish, schemaRole.canArchive, schemaRole.canDelete, schemaRole.canAdmin),
      eq(contentListing.projectionScope, 'published'),
      eq(contentListing.status, 'published')
    ))
    .orderBy(desc(contentListing.updatedAt), desc(contentListing.contentId))
    .limit(12)
  applyLifecyclePublicDeliveryHeaders(event)
  const layout = await resolvePublicLayoutRendering(event, {
    visibility: 'public', documentKind: 'site', documentId: 'home',
    schemaKey: null, schemaVersion: null, canonicalPath: '/'
  })
  const home = await publishedHome(event, db, layout.status === 'ready' ? layout.theme.colorMode : 'system')
  return { schemas, items, layout, home }
})
