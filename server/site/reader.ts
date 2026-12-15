import { bindPageDocument, pageVariables, variableText, type PageVariables } from '../../shared/page-variables'
import { and, eq } from 'drizzle-orm'
import type { H3Event } from 'h3'
import { escapePortableHtml as escape } from '../../shared/portable-content'
import { STANDALONE_DOCUMENT_STYLESHEET_PATH } from '../../shared/standalone-document'
import { getPublishedPage } from '../cms/page-delivery'
import { getPublicationRevision } from '../cms/publication'
import { getSchemaVersion } from '../cms/repo'
import { parseContentJson } from '../cms/content-json'
import type { resolvePublicRoute } from '../cms/public-routes'
import { resolvePublicSeo } from '../cms/public-seo'
import { content } from '../db/schema'
import type { Db } from '../db/db'
import { notFound } from '../utils/http'
import { resolvePublicLayoutRendering } from '../utils/layout-rendering'
import { requireTrustedRequestOrigin } from '../utils/request-origin'
import { getPublicSitePresentation } from '../utils/site-presentation-settings'
import { getPublicSiteThemeManifest } from '../utils/site-theme-settings'
import type { StandaloneOptions } from '../utils/standalone-document-renderer'
import { contentLists } from '../../shared/content-list'
import { renderPublishedPageBody } from './page-body'
import { renderArticle } from './document'
import { builtInLayout, renderLayout } from './layout'

type Route = NonNullable<Awaited<ReturnType<typeof resolvePublicRoute>>>

async function publishedDocument(db: Db, route: Route, event: H3Event, variables: PageVariables) {
  if (route.documentKind === 'page') {
    const page = await getPublishedPage(db, route.documentId)
    page.title = page.title && variableText(page.title, variables)
    page.content = bindPageDocument(page.content, variables)
    if (contentLists(page.content).length) event.context.listNonce = crypto.randomUUID()
    return (options: StandaloneOptions) => renderPublishedPageBody(db, page, options, new URL(event.path, options.origin), variables)
  }
  const key = route.schemaKey
  if (!key || route.documentKind !== 'content') throw notFound('Not found')
  const row = await db.select({ revision: content.publishedRevisionId }).from(content)
    .where(and(eq(content.id, route.documentId), eq(content.schemaKey, key))).get()
  if (!row?.revision) throw notFound('Not found')
  const revision = await getPublicationRevision(db, 'content', route.documentId, row.revision)
  if (!revision?.schemaVersion) throw notFound('Not found')
  const schema = await getSchemaVersion(db, key, revision.schemaVersion)
  if (!schema?.registry) throw notFound('Not found')
  const { registry } = schema
  return (options: StandaloneOptions) => renderArticle(parseContentJson(revision.contentJson), registry, options, revision.title || schema.title)
}

// Only canonical, anonymously readable routes reach this boundary. No session
// or working projection is used, even when the reader is signed in to Desk.
export async function renderReader(event: H3Event, db: Db, route: Route) {
  const origin = requireTrustedRequestOrigin(event)
  const { documentKind, documentId, schemaKey, canonicalPath } = route
  const variables = pageVariables(route.params, new URL(event.path, origin).searchParams)
  const [render, site, layout] = await Promise.all([
    publishedDocument(db, route, event, variables),
    getPublicSitePresentation(event),
    resolvePublicLayoutRendering(event, {
      visibility: 'public', documentKind, documentId, schemaKey, schemaVersion: null, canonicalPath
    }, undefined, variables)
  ])
  const [seo, theme] = await Promise.all([
    resolvePublicSeo({ event, db, site, documentKind, documentId, schemaKey, canonicalPath, overrides: route.seo, variables }),
    layout.status === 'ready' ? layout.theme : getPublicSiteThemeManifest(event)
  ])
  const preference = theme.siteModeEnabled ? theme.colorMode : site.appearance.colorMode
  const mode = preference === 'system' ? 'default' : preference
  const article = await render({ origin, colorMode: mode })
  const body = layout.status === 'ready' ? renderLayout(layout, article) : builtInLayout(site, article)
  const scheme = mode === 'default' ? '' : ` class="${mode}" style="color-scheme:${mode}"`
  const meta = { title: seo.title, description: seo.description, image: seo.imageUrl }
  const tags = Object.entries(meta).map(([name, value]) => value
    ? `<meta property="og:${name}" content="${escape(value)}"><meta name="twitter:${name}" content="${escape(value)}">`
    : '').join('')
  const styles = [STANDALONE_DOCUMENT_STYLESHEET_PATH, '/branding/reader.css']
  if (layout.status === 'ready') styles.push('/branding/layout.css')
  if (theme.siteModeEnabled) styles.push(theme.stylesheetUrl)
  const nonce = event.context.listNonce
  if (nonce) styles.push('/branding/content-lists.css')
  const script = nonce ? `<script nonce="${nonce}" src="/branding/content-lists.js" defer></script>` : ''
  return `<!doctype html><html lang="${escape(site.general.locale)}"${scheme}><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(seo.title)}</title><meta name="description" content="${escape(seo.description)}">
<link rel="canonical" href="${escape(seo.canonicalUrl)}"><link rel="icon" href="${escape(site.general.faviconUrl)}">
${tags}<meta property="og:type" content="${seo.ogType}"><meta property="og:url" content="${escape(seo.canonicalUrl)}">
<meta name="twitter:card" content="${seo.imageUrl ? 'summary_large_image' : 'summary'}">
<script type="application/ld+json">${JSON.stringify(seo.structuredData).replaceAll('<', '\\u003c')}</script>
${styles.map(href => `<link rel="stylesheet" href="${escape(href)}">`).join('')}
${script}</head><body data-halo-theme-enabled="${theme.siteModeEnabled}" data-halo-color-mode="${mode}">${body}</body></html>`
}
