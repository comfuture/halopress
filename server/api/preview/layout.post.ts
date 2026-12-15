import { bindPageDocument, pageVariables, variableText } from '../../../shared/page-variables'
import { readBody } from 'h3'
import { z } from 'zod'
import { extractAuthoredOutline } from '../../../shared/authored-document'
import { escapePortableHtml as escape } from '../../../shared/portable-content'
import { publicPathToHref } from '../../../shared/public-routing'
import { layoutDocumentSchema, layoutIdSchema } from '../../../shared/site-layout'
import { STANDALONE_DOCUMENT_STYLESHEET_PATH } from '../../../shared/standalone-document'
import { getPublishedPage } from '../../cms/page-delivery'
import { getCanonicalPublicPath } from '../../cms/public-routes'
import { getDb } from '../../db/db'
import { renderLayout } from '../../site/layout'
import { renderPublishedPageBody } from '../../site/page-body'
import { requireAdmin } from '../../utils/auth'
import { applyPreviewDeliveryHeaders } from '../../utils/delivery-policy'
import { badRequest, notFound } from '../../utils/http'
import { resolveLayoutRendering } from '../../utils/layout-rendering'
import { requireTrustedRequestOrigin } from '../../utils/request-origin'

// Only the preview frame needs a visual body when no sample is selected.
const skeletonStyle = `<style>
.layout-page-content { display: flex; }
.page-skeleton {
  flex: 1; display: grid; gap: 0.85rem; padding: clamp(1rem, 4vw, 3rem);
  grid-template-rows: 1.6rem .65rem .65rem minmax(8rem, 1fr) .65rem .65rem;
  background: color-mix(in srgb, currentColor 3%, transparent);
}
.page-skeleton span { background: currentColor; opacity: .09; border-radius: 4px; }
.page-skeleton span:first-child { width: 60%; }
.page-skeleton span:nth-child(3), .page-skeleton span:last-child { width: 83%; }
</style>`
const pageSkeleton = `<div class="page-skeleton" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span></div>`

const input = z.object({
  document: layoutDocumentSchema,
  colorMode: z.enum(['light', 'dark']).optional(),
  pageId: layoutIdSchema.optional()
}).strict()

export default defineEventHandler(async (event) => {
  applyPreviewDeliveryHeaders(event)
  await requireAdmin(event)
  const parsed = input.safeParse(await readBody(event))
  if (!parsed.success) throw badRequest('Check the Layout document and Page selection')
  const { document, pageId } = parsed.data
  const origin = requireTrustedRequestOrigin(event)
  const db = await getDb(event)
  const path = pageId ? await getCanonicalPublicPath(db, 'page', pageId) : '/'
  if (!path) throw notFound('Page not found')
  // The same publication snapshot supplies both body and TOC. A Desk session
  // must not switch either source to a working draft.
  const page = pageId ? await getPublishedPage(db, pageId) : null
  if (page) {
    const variables = pageVariables()
    page.title = page.title && variableText(page.title, variables)
    page.content = bindPageDocument(page.content, variables)
  }
  const projection = await resolveLayoutRendering({
    event,
    allowDisabledPreview: true,
    context: {
      visibility: 'preview',
      documentKind: page ? 'page' : 'site',
      documentId: page?.id ?? 'home',
      schemaKey: null,
      schemaVersion: null,
      canonicalPath: path
    },
    resolveAssignment: async () => ({
      status: 'ready', source: 'site', layoutId: document.layoutId, name: document.name, revision: 1, document
    }),
    resolveOutline: async () => page
      ? extractAuthoredOutline(page.content, { allowPageBlocks: true, allowPageHero: true })
      : []
  })
  if (projection.status !== 'ready') throw badRequest('Unable to preview this Layout')
  const { theme, site } = projection
  const colorMode = parsed.data.colorMode ?? (theme.colorMode === 'system' ? 'default' : theme.colorMode)
  const bodyHtml = page
    ? await renderPublishedPageBody(db, page, { origin, colorMode }, new URL(publicPathToHref(path), origin))
    : ''

  // Sandboxed srcdoc can have an opaque origin. Permit the trusted Site's styles
  // and images explicitly and keep navigation inert even inside the frame.
  const policy = `default-src 'none'; base-uri 'none'; form-action 'none'; style-src ${origin} 'unsafe-inline'; img-src ${origin}; font-src ${origin}`
  const styles = [
    STANDALONE_DOCUMENT_STYLESHEET_PATH, '/branding/reader.css', '/branding/layout.css',
    theme.stylesheetUrl, '/branding/content-lists.css'
  ]
  const scheme = colorMode === 'default' ? '' : ` class="${colorMode}" style="color-scheme:${colorMode}"`
  function frame(content: string) {
    return `<!doctype html><html lang="${escape(site.locale)}"${scheme}><head>
<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${escape(policy)}">
<meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(document.name)}</title>
${styles.map(href => `<link rel="stylesheet" href="${escape(new URL(href, origin).href)}">`).join('')}
${bodyHtml ? '' : skeletonStyle}
</head><body inert data-halo-theme-enabled="true" data-halo-color-mode="${colorMode}">${content}</body></html>`
  }
  return {
    projection,
    bodyDocumentHtml: bodyHtml ? frame(bodyHtml) : '',
    html: frame(renderLayout(projection, bodyHtml || pageSkeleton))
  }
})
