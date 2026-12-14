import { and, desc, eq, ne } from 'drizzle-orm'
import { getDb } from '../db/db'
import { contentListing, page, schemaActive } from '../db/schema'
import { requireAdmin } from '../utils/auth'
import { applyPrivateDeliveryHeaders } from '../utils/delivery-policy'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  applyPrivateDeliveryHeaders(event)
  const db = await getDb(event)
  const limit = 8
  type Document = { id: string, title: string | null, updatedAt: Date }
  const [pages, entries]: [Document[], (Document & { schemaKey: string })[]] = await Promise.all([
    db.select({ id: page.id, title: page.title, updatedAt: page.updatedAt })
      .from(page).where(ne(page.status, 'deleted'))
      .orderBy(desc(page.updatedAt), desc(page.id)).limit(limit),
    db.select({ id: contentListing.contentId, schemaKey: contentListing.schemaKey, title: contentListing.title, updatedAt: contentListing.updatedAt })
      .from(contentListing).innerJoin(schemaActive, eq(schemaActive.schemaKey, contentListing.schemaKey))
      .where(and(eq(contentListing.projectionScope, 'working'), ne(contentListing.status, 'deleted'), eq(schemaActive.status, 'active')))
      .orderBy(desc(contentListing.updatedAt), desc(contentListing.contentId)).limit(limit)
  ])
  return [...pages.map(item => ({ ...item, schemaKey: null })), ...entries]
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, limit)
})
