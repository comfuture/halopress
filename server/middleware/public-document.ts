import { sendRedirect, setResponseHeaders } from 'h3'
import { PUBLIC_PAGE_ROUTE_PREFIX, RESERVED_PUBLIC_PATH_SEGMENTS, publicPathFromDecodedSegments, publicPathToHref } from '../../shared/public-routing'
import { resolvePublicRoute } from '../cms/public-routes'
import { getDb } from '../db/db'
import { renderReader } from '../site/reader'
import { isInstallationReady } from '../utils/install'
import { getMissingCloudflareBindings } from '../utils/install-session'
import { applyLifecyclePublicDeliveryHeaders } from '../utils/delivery-policy'

export default defineEventHandler(async (event) => {
  if (event.method !== 'GET' && event.method !== 'HEAD') return
  const path = event.path.split('?', 1)[0]!
  if (path === '/' || path.startsWith('/_')) return
  let requested: string
  try {
    requested = publicPathFromDecodedSegments(path.split('/').filter(Boolean).map(decodeURIComponent), true)
  } catch {
    return
  }
  const first = requested.split('/')[1]!.toLocaleLowerCase('en-US')
  if (first !== PUBLIC_PAGE_ROUTE_PREFIX && RESERVED_PUBLIC_PATH_SEGMENTS.has(first)) return
  if (getMissingCloudflareBindings(event).length) return
  const db = await getDb(event)
  if (!await isInstallationReady(db)) return
  const route = await resolvePublicRoute(db, requested)
  if (!route || route.documentKind === 'schema') return
  if (route.routeKind === 'alias') return sendRedirect(event, publicPathToHref(route.canonicalPath), 301)
  const html = await renderReader(event, db, route)
  applyLifecyclePublicDeliveryHeaders(event)
  const widgetPolicy = event.context.listNonce ? `; script-src 'nonce-${event.context.listNonce}'; connect-src 'self'` : ''
  setResponseHeaders(event, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': 'default-src \'none\'; img-src \'self\'; style-src \'self\' \'unsafe-inline\'; font-src \'self\'; base-uri \'none\'; frame-ancestors \'self\'' + widgetPolicy,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin'
  })
  return event.method === 'HEAD' ? '' : html
})
