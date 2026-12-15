import { getQuery, setResponseHeaders } from 'h3'
import { siteTemplates } from '../../../../shared/site-templates'
import type { SiteTemplate } from '../../../../shared/site-template'
import type { ResolvedLayoutElement } from '../../../../shared/layout-rendering'
import { contentLists } from '../../../../shared/content-list'
import { compileSiteThemeCss } from '../../../../shared/site-theme'
import { createPortablePageRenderingForStandaloneV2, escapePortableHtml as escape } from '../../../../shared/portable-content'
import { STANDALONE_DOCUMENT_STYLESHEET_PATH } from '../../../../shared/standalone-document'
import { isSiteMenuStaticItem } from '../../../../shared/site-menu'
import { templateAdmin } from '../../../site/templates/admin'
import { renderLayout } from '../../../site/layout'
import { renderListShell, renderListStory } from '../../../site/content-lists'
import { getPublicSiteIdentity } from '../../../utils/site-presentation-settings'
import { notFound } from '../../../utils/http'
import { requireTrustedRequestOrigin } from '../../../utils/request-origin'

// Preview is inert and local to the catalog. No destination IDs or drafts are
// resolved from the live database, even if the site uses matching Schema keys.
function previewElements(template: SiteTemplate, siteName: string, logoUrl: string | null): ResolvedLayoutElement[] {
  const labels = template.menu.items.flatMap((item) => {
    if (isSiteMenuStaticItem(item)) return [item.label]
    const source = item.source
    if (source.type !== 'fieldOptions') return []
    const field = template.schema.fields.find(candidate => candidate.key === source.fieldId)
    return field?.enumValues?.map(option => option.label) ?? []
  })
  const items = labels.map((label, index) => ({
    id: 'preview-' + index, value: 'preview-' + index, label, to: '/', children: []
  }))
  return template.layout.elements.map((element): ResolvedLayoutElement => {
    switch (element.type) {
      case 'site-title': return { ...element, props: { ...element.props, siteName } }
      case 'site-logo': return { ...element, props: { ...element.props, siteName, logoUrl } }
      case 'menu': return { ...element, props: { ...element.props, menu: {
        status: 'ready', menuSetId: element.props.menuSetId, name: template.name,
        document: { version: 1, items }, digest: '0'.repeat(64)
      } } }
      case 'copyright': return { ...element, props: { ...element.props, text: '© ' + siteName } }
      case 'page-list': return { ...element, props: { ...element.props, items: [] } }
      case 'table-of-contents': return { ...element, props: { ...element.props, items: [] } }
      case 'paragraph': case 'heading': case 'spacer': case 'grouper': case 'columns': case 'divider': case 'search': case 'image': case 'page-content': return element
    }
  })
}

export default defineEventHandler(async (event) => {
  await templateAdmin(event)
  const { id, empty } = getQuery(event)
  const template = siteTemplates.find(candidate => candidate.id === id)
  const home = template?.pages.find(page => page.key === template.home)
  if (!template || !home) throw notFound('Template unavailable')
  const site = await getPublicSiteIdentity(event)
  const fragments = new Map<string, string>()
  for (const list of contentLists(home.content)) {
    const rows = (empty === '1' ? [] : template.samples)
      .filter(row => list.filters.every(filter => filter.values.includes(String(row.content[filter.fieldId]))))
      .slice(list.skip, list.skip + list.limit)
      .map(({ title, content }) => renderListStory({
        title, path: '/', image: null, category: undefined, createdAt: new Date(),
        description: typeof content.summary === 'string' ? content.summary : null
      }))
    const body = rows.length ? `<div class="halo-feed-body">${rows.join('')}</div>` : '<p role="status">No stories yet.</p>'
    const more = list.navigation === 'more' ? '<a class="halo-feed-more" href="/">More →</a>' : ''
    fragments.set(list.id, renderListShell(list, body + more, false))
  }
  const { html } = createPortablePageRenderingForStandaloneV2(home.content, {
    origin: requireTrustedRequestOrigin(event), colorMode: 'light'
  }, fragments)
  const layout = renderLayout({
    layoutId: template.layout.layoutId,
    document: template.layout,
    elements: previewElements(template, site.siteName, site.logoUrl)
  }, `<div class="template-home" data-design="${template.design}"><h1>${escape(home.title)}</h1><div class="template-body">${html}</div></div>`)
  setResponseHeaders(event, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': 'default-src \'none\'; img-src \'self\'; style-src \'self\' \'unsafe-inline\'; base-uri \'none\'; frame-ancestors \'self\''
  })
  return `<!doctype html><html lang="${escape(site.locale)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${escape(template.name)}</title>
    <link rel="stylesheet" href="/branding/reader.css"><link rel="stylesheet" href="/branding/layout.css">
    <link rel="stylesheet" href="${STANDALONE_DOCUMENT_STYLESHEET_PATH}"><link rel="stylesheet" href="/branding/content-lists.css">
    <style>${compileSiteThemeCss(template.theme)}</style><link rel="stylesheet" href="/branding/template-home.css">
    </head><body inert data-halo-color-mode="light">${layout}</body></html>`
})
