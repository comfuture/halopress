import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from '@vue/server-renderer'
import LayoutBlock from '../app/components/layout-renderer/LayoutBlock'
import { renderLayout } from '../server/site/layout'
import { layoutGridStyle } from '../shared/site-layout-renderer'

import {
  LAYOUT_RENDERING_MAX_DIAGNOSTICS,
  layoutDiagnosticSchema,
  layoutRenderProjectionSchema,
  parseLayoutRenderProjection,
  resolvedLayoutElementSchema
} from '../shared/layout-rendering'
import {
  createLayoutDocumentFromPreset,
  layoutElementTypes,
  type LayoutDocument,
  type LayoutElement,
  type LayoutElementType
} from '../shared/site-layout'

const digest = 'a'.repeat(64)
const alternateDigest = 'b'.repeat(64)

const context = {
  visibility: 'public' as const,
  documentKind: 'page' as const,
  documentId: 'page-1',
  schemaKey: null,
  schemaVersion: null,
  canonicalPath: '/guides/getting-started'
}

function byType(document: LayoutDocument, type: LayoutElementType) {
  const element = document.elements.find(candidate => candidate.type === type)
  if (!element) throw new Error(`Missing ${type} test element`)
  return element
}

function base(element: LayoutElement) {
  return {
    id: element.id,
    region: element.region,
    order: element.order
  }
}

function createReadyProjection() {
  const document = createLayoutDocumentFromPreset('grid', 'public-grid', 'Public grid')
  document.version = 2
  const blocks = [
    { id: 'lead', type: 'paragraph', props: { text: 'News <today>', href: '/news?topic=arts&topic=music' }, region: 'header', order: 3 },
    { id: 'contact', type: 'heading', props: { text: 'Contact', level: 3 }, region: 'footer', order: 1 },
    { id: 'sponsor', type: 'image', props: { assetId: 'brand', alt: 'A "logo"', href: 'https://example.test' }, region: 'footer', order: 2 },
    { id: 'rule', type: 'divider', props: {}, region: 'footer', order: 3 },
    { id: 'find', type: 'search', props: {}, region: 'header', order: 0, parent: { id: 'tools', column: 0 } },
    { id: 'tools', type: 'grouper', props: { direction: 'row', align: 'center', gap: 12 }, region: 'header', order: 4 },
    { id: 'pair', type: 'columns', props: { count: 2, narrow: 1, ratio: 'wideLeft' }, region: 'footer', order: 4 },
    { id: 'space', type: 'spacer', props: { size: 'flexible' }, region: 'footer', order: 0, parent: { id: 'pair', column: 1 } }
  ] satisfies LayoutElement[]
  document.elements.push(...blocks)
  for (const element of document.elements) {
    if (element.type === 'page-list') element.props.intro = [{ type: 'heading', props: { level: 2, text: 'Read next' } }]
    if (element.type === 'table-of-contents') element.props.intro = [
      { type: 'paragraph', props: { text: 'In this guide' } },
      { type: 'image', props: { assetId: 'bookmark', alt: '', href: '/guide' } }
    ]
  }
  const menu = {
    status: 'ready' as const,
    menuSetId: 'global-navigation',
    name: 'Global navigation',
    document: {
      version: 1 as const,
      items: [{
        id: 'home',
        label: 'Home',
        to: '/',
        value: 'home',
        children: []
      }]
    },
    digest
  }

  return {
    contractVersion: 1 as const,
    status: 'ready' as const,
    context,
    revision: digest,
    source: 'page' as const,
    layoutId: document.layoutId,
    name: document.name,
    layoutRevision: 3,
    document,
    theme: {
      contractVersion: 1 as const,
      siteModeEnabled: true,
      revision: digest,
      stylesheetRevision: alternateDigest,
      stylesheetUrl: `https://press.example.com/_halo/theme/v1/${alternateDigest}.css`,
      colorMode: 'system' as const
    },
    site: {
      revision: alternateDigest,
      siteName: 'HaloPress',
      description: 'A public HaloPress Site.',
      locale: 'en-US',
      logoUrl: '/assets/site-logo/raw',
      faviconUrl: '/assets/site-favicon/raw',
      socialImageUrl: '/assets/site-social/raw'
    },
    elements: [
      ...blocks,
      {
        ...base(byType(document, 'page-content')),
        type: 'page-content' as const,
        props: {}
      },
      {
        ...base(byType(document, 'site-logo')),
        type: 'site-logo' as const,
        props: {
          ...byType(document, 'site-logo').props,
          siteName: 'HaloPress',
          logoUrl: '/assets/site-logo/raw'
        }
      },
      {
        ...base(byType(document, 'site-title')),
        type: 'site-title' as const,
        props: {
          ...byType(document, 'site-title').props,
          siteName: 'HaloPress'
        }
      },
      {
        ...base(byType(document, 'menu')),
        type: 'menu' as const,
        props: {
          ...byType(document, 'menu').props,
          menu
        }
      },
      {
        ...base(byType(document, 'page-list')),
        type: 'page-list' as const,
        props: {
          ...byType(document, 'page-list').props,
          items: [{
            id: 'page-2',
            title: 'About',
            path: '/about',
            publishedAt: '2026-07-18T00:00:00.000Z'
          }]
        }
      },
      {
        ...base(byType(document, 'table-of-contents')),
        type: 'table-of-contents' as const,
        props: {
          ...byType(document, 'table-of-contents').props,
          items: [{ id: 'halo-heading-introduction', level: 2 as const, text: 'Introduction' }]
        }
      },
      {
        ...base(byType(document, 'copyright')),
        type: 'copyright' as const,
        props: {
          ...byType(document, 'copyright').props,
          text: '© 2026 HaloPress'
        }
      }
    ],
    diagnostics: []
  }
}

describe('runtime Layout rendering contract', () => {
  it('strictly discriminates disabled, built-in fallback, and ready projections', () => {
    const disabled = {
      contractVersion: 1,
      status: 'disabled',
      context,
      revision: digest,
      reason: 'site-disabled'
    }
    const fallback = {
      contractVersion: 1,
      status: 'built-in-fallback',
      context,
      revision: digest,
      reason: 'unassigned',
      diagnostics: [{ code: 'layout-unassigned', message: 'No effective Layout is assigned.' }]
    }
    const ready = createReadyProjection()

    expect(parseLayoutRenderProjection(disabled).success).toBe(true)
    expect(parseLayoutRenderProjection(fallback).success).toBe(true)
    expect(parseLayoutRenderProjection(ready).success).toBe(true)

    expect(layoutRenderProjectionSchema.safeParse({ ...disabled, diagnostics: [] }).success).toBe(false)
    expect(layoutRenderProjectionSchema.safeParse({ ...fallback, layoutId: 'stored-layout' }).success).toBe(false)
    expect(layoutRenderProjectionSchema.safeParse({ ...ready, componentName: 'LayoutRenderer' }).success).toBe(false)
    expect(layoutRenderProjectionSchema.safeParse({ ...ready, status: 'fallback' }).success).toBe(false)
  })

  it('bounds diagnostics and accepts only the finite diagnostic vocabulary', () => {
    const diagnostics = Array.from({ length: LAYOUT_RENDERING_MAX_DIAGNOSTICS }, (_, index) => ({
      code: 'element-unavailable' as const,
      elementId: `element-${index}`,
      message: `Element ${index} is unavailable.`
    }))
    const fallback = {
      contractVersion: 1,
      status: 'built-in-fallback',
      context,
      revision: digest,
      reason: 'explicit-assignment-unavailable',
      diagnostics
    }

    expect(layoutRenderProjectionSchema.safeParse(fallback).success).toBe(true)
    expect(layoutRenderProjectionSchema.safeParse({
      ...fallback,
      diagnostics: [...diagnostics, diagnostics[0]]
    }).success).toBe(false)
    expect(layoutDiagnosticSchema.safeParse({ code: 'runtime-exception', message: 'Unsafe detail' }).success).toBe(false)
    expect(layoutDiagnosticSchema.safeParse({ code: 'element-unavailable', message: 'x'.repeat(501) }).success).toBe(false)
  })

  it('keeps the resolved element union exhaustive across all semantic types', () => {
    const ready = createReadyProjection()
    const resolvedTypes = ready.elements.map(element => element.type)

    expect(resolvedTypes).toHaveLength(layoutElementTypes.length)
    expect(new Set(resolvedTypes)).toEqual(new Set(layoutElementTypes))
    for (const element of ready.elements) {
      expect(resolvedLayoutElementSchema.safeParse(element).success, element.type).toBe(true)
    }
    expect(resolvedLayoutElementSchema.safeParse({
      id: 'runtime-component',
      region: 'content',
      order: 0,
      type: 'vue-component',
      props: {}
    }).success).toBe(false)
  })

  it('renders matching escaped Worker and Vue blocks, introductions and a native search form', async () => {
    const projection = layoutRenderProjectionSchema.parse(createReadyProjection())
    if (projection.status !== 'ready') throw new Error('Missing test projection')
    const html = renderLayout(projection, '<article>Reader</article>')
    for (const element of projection.elements) {
      const blocks = element.type === 'page-list' || element.type === 'table-of-contents'
        ? element.props.intro ?? []
        : element.type === 'paragraph' || element.type === 'heading' || element.type === 'image' ? [element] : []
      for (const block of blocks) {
        const markup = await renderToString(h(LayoutBlock, { block }))
        // Vue serializes empty attributes without a value.
        expect(html).toContain(markup.replace(' alt>', ' alt="">'))
      }
    }
    expect(html).toContain('href="/news?topic=arts&amp;topic=music">News &lt;today&gt;</a>')
    expect(html).toContain('<h3 class="layout-block" data-layout-element="heading">Contact</h3>')
    expect(html).toContain('src="/assets/brand/raw" alt="A &quot;logo&quot;"')
    expect(html).toContain('href="/guide" aria-label="/guide"')
    expect(html).toMatch(/Read next<\/h2><ul><li><a href="\/about">About/)
    expect(html).toMatch(/In this guide<\/p><figure.*<\/figure><[ou]l><li.*#halo-heading-introduction/)
    expect(html).toMatch(/class="layout-grouper".*gap:12px;align-items:center"><form class="layout-search"/)
    expect(html).toMatch(/class="halo-columns layout-columns".*data-ratio="wideLeft" data-narrow="1"><div class="halo-column"><\/div><div class="halo-column"><div data-layout-element="spacer"/)
    expect(html.match(/data-layout-element="spacer"/g)).toHaveLength(1)
    expect(html).toContain('<hr class="layout-divider"')
    expect(html).toMatch(/role="search" action="\/search" method="get">\s*<input type="search" name="q"/)
    expect(html.match(/<main /g)).toHaveLength(1)
  })

  it('allocates the remaining height to the body row independently at each viewport', () => {
    const projection = layoutRenderProjectionSchema.parse(createReadyProjection())
    if (projection.status !== 'ready') throw new Error('Missing test projection')
    const grid = projection.document.grid
    const tracks = layoutGridStyle(grid)
    expect(tracks).toEqual({
      '--layout-mobile-rows': 'auto auto minmax(min-content, 1fr)',
      '--layout-tablet-rows': 'auto minmax(min-content, 1fr)',
      '--layout-desktop-rows': 'auto minmax(min-content, 1fr)'
    })
    const html = renderLayout(projection, 'Short Page')
    for (const [name, value] of Object.entries(tracks)) expect(html).toContain(`${name}:${value}`)
    const blank = createLayoutDocumentFromPreset('blank', 'solo', 'Solo')
    expect(Object.values(layoutGridStyle(blank.grid))).toEqual(Array(3).fill('minmax(min-content, 1fr)'))
  })

  it('rejects unsafe links, arbitrary image paths and nested placeholders in resolved blocks', () => {
    const base = { id: 'copy', region: 'footer', order: 1 }
    for (const block of [
      { type: 'heading', props: { level: 1, text: 'Override title' } },
      { type: 'paragraph', props: { text: 'Danger', href: 'javascript:alert(1)' } },
      { type: 'image', props: { assetId: '../secret', alt: '' } },
      { type: 'search', props: { action: 'https://external.test' } }
    ]) {
      expect(resolvedLayoutElementSchema.safeParse({ ...base, ...block }).success).toBe(false)
    }
    const toc = createReadyProjection().elements.find(element => element.type === 'table-of-contents')!
    expect(resolvedLayoutElementSchema.safeParse({
      ...toc, props: { ...toc.props, intro: [{ type: 'search', props: {} }] }
    }).success).toBe(false)
  })

  it('rejects Nuxt application Layout, renderer, import, and executable vocabulary at the runtime boundary', () => {
    const ready = createReadyProjection()
    const attacks: Array<{ label: string, mutate: (candidate: any) => void }> = [
      { label: 'Nuxt application Layout selector', mutate: candidate => { candidate.document.nuxtLayout = 'default' } },
      { label: 'Desk component', mutate: candidate => { candidate.elements[0].component = 'DeskLayout' } },
      { label: 'dynamic component key', mutate: candidate => { candidate.elements[0].props.componentKey = 'PageContent' } },
      { label: 'dynamic import', mutate: candidate => { candidate.elements[0].props.importPath = '~/components/PageContent.vue' } },
      { label: 'Tailwind class', mutate: candidate => { candidate.elements[0].props.class = 'grid grid-cols-12' } },
      { label: 'Nuxt UI payload', mutate: candidate => { candidate.elements[0].props.ui = { root: 'unsafe' } } },
      { label: 'slot template', mutate: candidate => { candidate.elements[0].props.slots = { default: '<main />' } } },
      { label: 'arbitrary HTML', mutate: candidate => { candidate.elements[0].props.html = '<script>alert(1)</script>' } },
      { label: 'arbitrary CSS', mutate: candidate => { candidate.elements[0].props.css = 'body { display: none }' } },
      { label: 'arbitrary JavaScript', mutate: candidate => { candidate.elements[0].props.script = 'alert(1)' } },
      { label: 'editor canvas', mutate: candidate => { candidate.document.elements[0].component = 'LayoutCanvas' } },
      { label: 'workspace shell name', mutate: candidate => { candidate.document.name = 'SiteWorkspaceShell' } }
    ]

    for (const attack of attacks) {
      const candidate = structuredClone(ready)
      attack.mutate(candidate)
      expect(layoutRenderProjectionSchema.safeParse(candidate).success, attack.label).toBe(false)
    }
  })
})
