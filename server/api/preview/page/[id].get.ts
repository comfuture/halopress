import { bindPageDocument, pageVariables, variableText } from '../../../../shared/page-variables'
import { publicRoutePattern } from '../../../../shared/public-routing'
import { eq } from 'drizzle-orm'
import { getQuery } from 'h3'

import { extractAuthoredOutline } from '../../../../shared/authored-document'
import { parseStoredPageContent } from '../../../cms/page-content'
import { publicationMetadata } from '../../../cms/publication'
import { getDb } from '../../../db/db'
import { page as pageTable } from '../../../db/schema'
import { requireAdmin } from '../../../utils/auth'
import { applyPreviewDeliveryHeaders } from '../../../utils/delivery-policy'
import { notFound, sendH3Error } from '../../../utils/http'
import {
  resolvePreviewLayoutCanonicalPath,
  resolvePreviewPageLayoutRendering
} from '../../../utils/layout-rendering'
import { createStandalonePageRenderingForEvent } from '../../../utils/standalone-document-renderer'

export default defineEventHandler(async (event) => {
  applyPreviewDeliveryHeaders(event)
  try {
    await requireAdmin(event)
  } catch (error: any) {
    if (error?.statusCode === 401) return sendH3Error(event, notFound('Page not found'))
    throw error
  }
  const id = event.context.params?.id as string
  const db = await getDb(event)
  const row = await db.select().from(pageTable).where(eq(pageTable.id, id)).get()
  if (!row || row.status === 'deleted') return sendH3Error(event, notFound('Page not found'))
  const { sample, search } = getQuery(event)
  const path = new URLSearchParams(typeof sample === 'string' ? sample : '')
  const names = publicRoutePattern(row.publicPath ?? '').names
  const vars = pageVariables(Object.fromEntries(names.map(name => [name, path.get(name) ?? ''])),
    new URLSearchParams(typeof search === 'string' ? search : ''))
  const content = bindPageDocument(parseStoredPageContent(row.contentJson), vars)
  const includeRendering = getQuery(event).rendering !== '0'
  return {
    id: row.id,
    title: row.title && variableText(row.title, vars),
    status: row.status,
    content,
    ...(includeRendering ? { rendering: createStandalonePageRenderingForEvent(event, content) } : {}),
    layout: await resolvePreviewPageLayoutRendering(event, {
      visibility: 'preview',
      documentKind: 'page',
      documentId: row.id,
      schemaKey: null,
      schemaVersion: null,
      canonicalPath: resolvePreviewLayoutCanonicalPath(row.publicPath)
    }, () => extractAuthoredOutline(content, { allowPageBlocks: true, allowPageHero: true })),
    updatedAt: row.updatedAt,
    ...publicationMetadata(row)
  }
})
