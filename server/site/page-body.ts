import type { PageVariables } from '../../shared/page-variables'
import { escapePortableHtml } from '../../shared/portable-content'
import type { getPublishedPage } from '../cms/page-delivery'
import type { Db } from '../db/db'
import type { StandaloneOptions } from '../utils/standalone-document-renderer'
import { renderPageWithLists } from './content-lists'

/** Same publication fragment in the reader and the isolated Layout canvas. */
export async function renderPublishedPageBody(
  db: Db,
  page: Awaited<ReturnType<typeof getPublishedPage>>,
  options: StandaloneOptions,
  url: URL,
  variables?: PageVariables
) {
  const title = escapePortableHtml(page.title || 'Untitled page')
  const body = await renderPageWithLists(db, page, options, url, variables)
  return `<article data-site-document-renderer><header><h1>${title}</h1></header>${body}</article>`
}
