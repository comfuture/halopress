import { bindPageDocument, pageVariables, variableText } from '../../../../shared/page-variables'
import { resolvePublicRoute } from '../../../cms/public-routes'
import { getQuery } from 'h3'
import { getPublishedPage } from '../../../cms/page-delivery'
import { getDb } from '../../../db/db'
import { applyPublicDeliveryHeaders } from '../../../utils/delivery-policy'
import { notFound } from '../../../utils/http'
import {
  applyPortablePublicEnvelopeHeaders
} from '../../../utils/portable-content-delivery'
import { createStandalonePageRenderingForEvent } from '../../../utils/standalone-document-renderer'

export default defineEventHandler(async (event) => {
  const id = event.context.params?.id as string
  if (!id) throw notFound('Page not found')
  const db = await getDb(event)
  const result = await getPublishedPage(db, id)
  const { rendering, path, search } = getQuery(event)
  if (typeof path === 'string') {
    const route = await resolvePublicRoute(db, path)
    if (route?.documentKind !== 'page' || route.documentId !== id || route.routeKind !== 'canonical') throw notFound('Page not found')
    const vars = pageVariables(route.params, new URLSearchParams(typeof search === 'string' ? search : ''))
    result.title = result.title && variableText(result.title, vars)
    result.content = bindPageDocument(result.content, vars)
  }
  const includeRendering = rendering !== '0'
  const response = {
    ...result,
    ...(includeRendering
      ? { rendering: createStandalonePageRenderingForEvent(event, result.content) }
      : {})
  }
  applyPublicDeliveryHeaders(event)
  if (applyPortablePublicEnvelopeHeaders(event, response)) return
  return response
})
