import { bindPageDocument, pageVariables, variableText } from '../../shared/page-variables'
import type { H3Event } from 'h3'
import type { Db } from '../db/db'
import type { PublishedHome } from '../../shared/published-home'
import { getPublishedPage } from '../cms/page-delivery'
import { getActiveSiteTemplate } from '../utils/site-templates'
import { requireTrustedRequestOrigin } from '../utils/request-origin'
import { renderPageWithLists } from './content-lists'

export async function publishedHome(event: H3Event, db: Db, mode: 'system' | 'light' | 'dark'): Promise<PublishedHome | null> {
  const active = await getActiveSiteTemplate(event)
  if (!active) return null
  const page = await getPublishedPage(db, active.homeId).catch((error) => {
    // Withdrawing the assigned Page restores the generic homepage immediately.
    if (error.statusCode === 404) return null
    throw error
  })
  if (!page) return null
  const origin = requireTrustedRequestOrigin(event)
  const url = new URL(event.path, origin)
  url.pathname = '/'
  const vars = pageVariables({}, url.searchParams)
  page.content = bindPageDocument(page.content, vars)
  const html = await renderPageWithLists(db, page, { origin, colorMode: mode === 'system' ? 'default' : mode }, url, vars)
  return { design: active.design, title: variableText(page.title || '', vars), html }
}
