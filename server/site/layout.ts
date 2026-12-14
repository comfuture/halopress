import type { LayoutRenderProjection, ResolvedLayoutElement } from '../../shared/layout-rendering'
import type { ResolvedSiteMenuDocument } from '../../shared/site-menu'
import type { PublicSitePresentation } from '../../shared/site-presentation'
import { escapePortableHtml as escape } from '../../shared/portable-content'
import { publicPathToHref } from '../../shared/public-routing'

type Ready = Extract<LayoutRenderProjection, { status: 'ready' }>
type Link = { label: string, to: string, target?: string, badge?: string | number }

function label(item: Link) {
  const badge = item.badge == null ? '' : ` <small>${escape(String(item.badge))}</small>`
  return escape(item.label) + badge
}

function link(item: Link) {
  const target = item.target === '_blank' ? ' target="_blank" rel="noopener noreferrer"' : ''
  return `<a href="${escape(item.to)}"${target}>${label(item)}</a>`
}

function navigation(menu: ResolvedSiteMenuDocument) {
  return menu.items.map(item => item.children.length
    ? `<details><summary>${label(item)}</summary>${item.children.map(link).join('')}</details>`
    : link(item)).join('')
}

export function builtInLayout(site: PublicSitePresentation, content: string) {
  const { general, footer } = site
  const name = escape(general.siteName)
  const logo = general.logoUrl ? `<img src="${escape(general.logoUrl)}" alt="">` : ''
  const copyright = footer.copyright || `© ${new Date().getUTCFullYear()} ${general.siteName}`
  return `<div data-built-in-layout-renderer>
    <header><a class="brand" href="/">${logo}${name}</a><nav>${navigation(site.navigation)}</nav><a href="/search">Search</a></header>
    <main>${content}</main><footer>${escape(copyright)}<nav>${footer.links.map(item => link({ ...item, target: item.destination.type === 'external' && item.destination.newWindow ? '_blank' : undefined })).join('')}</nav></footer>
  </div>`
}

type Renderers = { [K in ResolvedLayoutElement['type']]: (element: Extract<ResolvedLayoutElement, { type: K }>) => string }

export function renderLayout(layout: Pick<Ready, 'document' | 'layoutId' | 'elements'>, content: string) {
  const home = (html: string, target: string) => target === 'home' ? `<a href="/">${html}</a>` : html
  const registry: Renderers = {
    'page-content': () => `<main class="layout-page-content" data-layout-element="page-content">${content}</main>`,
    'site-logo': ({ props }) => {
      const image = props.logoUrl ? `<img src="${escape(props.logoUrl)}" alt="${escape(props.siteName)}">` : ''
      return `<div class="layout-site-logo" data-layout-element="site-logo" data-logo-size="${props.size}">${image && home(image, props.link)}</div>`
    },
    'site-title': ({ props }) => `<div class="layout-site-title" data-layout-element="site-title" data-emphasis="${props.emphasis}">${home(escape(props.siteName), props.link)}</div>`,
    'menu': ({ props }) => `<nav class="layout-menu" data-layout-element="menu" data-orientation="${props.orientation}">${navigation(props.menu.document)}</nav>`,
    'page-list': ({ props }) => `<nav class="layout-page-list" data-layout-element="page-list"><ul>${props.items.map(item => `<li>${link({ to: publicPathToHref(item.path), label: item.title })}</li>`).join('')}</ul></nav>`,
    'table-of-contents': ({ props }) => {
      const tag = props.marker === 'ordered' ? 'ol' : 'ul'
      const items = props.items.map(item => `<li data-heading-level="${item.level}">${link({ to: '#' + item.id, label: item.text })}</li>`).join('')
      return `<nav class="layout-table-of-contents" data-layout-element="table-of-contents" aria-label="Table of contents"><${tag}>${items}</${tag}></nav>`
    },
    'copyright': ({ props }) => `<small class="layout-copyright" data-layout-element="copyright">${escape(props.text)}</small>`
  }
  const grid = layout.document.grid
  const regions = grid.regions.map((region) => {
    const styles: string[] = []
    const visibility = (['mobile', 'tablet', 'desktop'] as const).map((size) => {
      const placement = region.placement[size]
      for (const key of ['row', 'column', 'span'] as const) styles.push(`--layout-${size}-${key}:${placement[key]}`)
      return `data-${size}-visible="${placement.visibility === 'visible'}"`
    })
    const elements = layout.elements.filter(element => element.region === region.id)
      .sort((a, b) => a.order - b.order).map(element => registry[element.type](element as never)).join('')
    return `<section class="layout-runtime-region" data-layout-region="${region.id}" data-layout-flow="${region.flow}" ${visibility.join(' ')} style="${styles.join(';')}">${elements}</section>`
  })
  return `<div class="layout-runtime" data-layout-renderer data-layout-id="${escape(layout.layoutId)}" data-layout-gap="${grid.gap}" data-layout-max-width="${grid.maxWidth}"><div class="layout-runtime-grid">${regions.join('')}</div></div>`
}
