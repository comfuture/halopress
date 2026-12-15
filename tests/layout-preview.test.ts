import { eq } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createLayoutDocumentFromPreset, LAYOUT_DOCUMENT_VERSION } from '../shared/site-layout'
import { layoutRenderProjectionSchema } from '../shared/layout-rendering'
import {
  content, contentListing, layoutResource, page, publicationRevision, publicRoute,
  schema, schemaActive, schemaRole, siteMenuSet, userRole
} from '../server/db/schema'
import { runMigrations } from '../server/utils/install'
import { createTestSqliteDb } from './fixtures/sqlite'

const author = vi.hoisted(() => ({
  requireAdmin: vi.fn(async () => undefined),
  readBody: vi.fn<() => Promise<unknown>>()
}))

vi.mock('h3', async importOriginal => ({
  ...await importOriginal<typeof import('h3')>(),
  readBody: author.readBody
}))
vi.mock('../server/utils/auth', () => ({ requireAdmin: author.requireAdmin }))
vi.mock('../server/db/db', () => ({ getDb: async () => fixture.db }))
vi.mock('../server/utils/request-origin', () => ({ requireTrustedRequestOrigin: () => 'https://press.test' }))
vi.mock('../server/utils/site-theme-settings', () => ({
  getPublicSiteThemeManifest: async () => ({
    contractVersion: 1, siteModeEnabled: false, revision: 'a'.repeat(64), stylesheetRevision: 'b'.repeat(64),
    stylesheetUrl: 'https://press.test/_halo/theme/v1/theme.css', colorMode: 'dark'
  })
}))
vi.mock('../server/utils/site-presentation-settings', () => ({
  getPublicSiteIdentity: async () => ({
    revision: 'c'.repeat(64), siteName: 'Morning Press', description: 'Daily', locale: 'en',
    logoUrl: '/assets/logo/raw', faviconUrl: '/branding/favicon.png', socialImageUrl: '/branding/social.png'
  })
}))

let fixture: Awaited<ReturnType<typeof createTestSqliteDb>>
let preview: typeof import('../server/api/preview/layout.post')['default']
const now = new Date('2026-12-12T01:00:00Z')
const dates = { createdAt: now, updatedAt: now }
const response = { setHeader: vi.fn() }

function request(body: unknown) {
  author.readBody.mockResolvedValue(body)
  return preview({ context: {}, node: { req: { headers: {} }, res: response } } as any)
}

beforeAll(async () => {
  vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
  preview = (await import('../server/api/preview/layout.post')).default
})
beforeEach(async () => {
  vi.clearAllMocks()
  fixture = await createTestSqliteDb()
  await runMigrations(fixture.db)
})
afterEach(() => fixture.close())
afterAll(() => vi.unstubAllGlobals())

async function seedPage() {
  const db = fixture.db
  await db.insert(page).values({
    ...dates, id: 'story', title: 'Secret title', contentJson: '{"draft":"Secret body"}', publishedRevisionId: 'live'
  })
  await db.insert(publicationRevision).values({
    id: 'live', documentId: 'story', documentKind: 'page', createdAt: now, title: 'Live <title>',
    contentJson: JSON.stringify({ type: 'doc', content: [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Manual' }] },
      { type: 'paragraph', content: [{ type: 'text', text: '<script>draft()</script>' }] }
    ] })
  })
  await db.insert(publicRoute).values({
    ...dates, documentKind: 'page', documentId: 'story', routeKind: 'canonical', path: '/help/story'
  })
  await db.insert(siteMenuSet).values({
    ...dates, id: 'links', name: 'Links', nameKey: 'links', bootstrapOwned: false,
    documentJson: JSON.stringify({ version: 1, items: [
      { id: 'published', label: 'Live link', children: [], destination: { type: 'page', pageId: 'story' } },
      { id: 'hidden', label: 'Secret link', children: [], destination: { type: 'page', pageId: 'other' } }
    ] })
  })
}

describe('unsaved Layout preview', () => {
  it('applies private headers and authorizes administrators before reading a draft', async () => {
    author.requireAdmin.mockRejectedValueOnce({ statusCode: 401 })
    await expect(request({})).rejects.toMatchObject({ statusCode: 401 })
    expect(author.readBody).not.toHaveBeenCalled()
    expect(response.setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-store')
    expect(response.setHeader).toHaveBeenCalledWith('X-Robots-Tag', 'noindex, nofollow, noarchive')
  })

  it('rejects runtime data, injected content and invalid body slots before composing', async () => {
    const document = createLayoutDocumentFromPreset('blank', 'draft', 'New')
    for (const body of [
      { document, bodyHtml: '<script>' },
      { document, colorMode: 'dark" onload="alert(1)' },
      { document: { ...document, component: 'Desk' } },
      { document: { ...document, elements: [] } },
      { document: { ...document, elements: [...document.elements, ...document.elements] } }
    ]) await expect(request(body)).rejects.toMatchObject({ statusCode: 400 })
  })

  it('renders an inert frame without creating a Layout or requiring a Page or enabled site', async () => {
    const document = createLayoutDocumentFromPreset('grid', 'scratch', 'Unsaved')
    const result = await request({ document })
    expect(result.html).toContain('class="page-skeleton"')
    expect(result.bodyDocumentHtml).toBe('')
    expect(result.projection).toMatchObject({ status: 'ready', context: { visibility: 'preview', documentKind: 'site' } })
    expect(result.html).toContain('<body inert')
    expect(result.html).toContain('Content-Security-Policy')
    expect(result.html).toContain('https://press.test/_halo/theme/v1/theme.css')
    expect(result.html).toContain('Morning Press')
    expect(result.html).toContain('/assets/logo/raw')
    expect(result.html).not.toContain('<script')
    expect(await fixture.db.select().from(layoutResource)).toEqual([])
  })

  it.each(['light', 'dark'])('uses the Desk %s palette throughout both isolated frames', async (colorMode) => {
    await seedPage()
    const document = createLayoutDocumentFromPreset('blank', 'draft', 'Preview')
    const result = await request({ document, pageId: 'story', colorMode })
    expect(result.projection.theme.colorMode).toBe('dark')
    for (const frame of [result.html, result.bodyDocumentHtml]) {
      expect(frame).toContain(`class="${colorMode}" style="color-scheme:${colorMode}"`)
      expect(frame).toContain(`<body inert data-halo-theme-enabled="true" data-halo-color-mode="${colorMode}">`)
      expect(frame).toMatch(new RegExp(`class="halo-content[^"]*"[^>]+data-halo-color-mode="${colorMode}"`))
    }
  })

  it('uses a single published snapshot for the body, menu, Page list and linked outline', async () => {
    await seedPage()
    const document = createLayoutDocumentFromPreset('grid', 'draft', 'Preview </title><script>')
    document.version = LAYOUT_DOCUMENT_VERSION
    document.elements.find(element => element.type === 'menu')!.props.menuSetId = 'links'
    document.elements.push({ id: 'note', type: 'paragraph', region: 'header', order: 3, props: { text: 'Draft announcement' } })
    const result = await request({ document, pageId: 'story' })
    const projection = layoutRenderProjectionSchema.parse(result.projection)
    if (projection.status !== 'ready') throw new Error('Expected a ready Layout preview')
    expect(projection.context).toMatchObject({ documentId: 'story', canonicalPath: '/help/story', visibility: 'preview' })
    const toc = projection.elements.find(element => element.type === 'table-of-contents')
    const heading = toc?.props.items[0]
    expect(heading?.text).toBe('Manual')
    expect(result.bodyDocumentHtml).toContain(`id="${heading?.id}"`)
    expect(result.bodyDocumentHtml).toContain('Live &lt;title&gt;')
    expect(result.bodyDocumentHtml).toContain('&lt;script&gt;draft()&lt;/script&gt;')
    expect(result.html).not.toContain('class="page-skeleton"')
    expect(result.bodyDocumentHtml).not.toContain('data-layout-renderer')
    expect(result.html).toContain('data-layout-renderer')
    expect(result.html).toContain('Draft announcement')
    expect(result.html).toContain('Live link')
    expect(result.html).toContain('Live &lt;title&gt;')
    expect(JSON.stringify(result)).not.toContain('Secret')
    expect(result.html).not.toContain('<script')
  })

  it('previews published Page feeds without shipping the reader script or working entries', async () => {
    await seedPage()
    const db = fixture.db
    const document = createLayoutDocumentFromPreset('blank', 'draft', 'New')
    const feed = { type: 'contentList', attrs: { id: 'recent', schemaKey: 'post', navigation: 'pages' } }
    await db.update(publicationRevision).set({ contentJson: JSON.stringify({ type: 'doc', content: [feed] }) })
    await db.insert(userRole).values({ roleKey: 'anonymous', title: 'Anonymous', level: 0 }).onConflictDoNothing()
    await db.insert(schema).values({
      schemaKey: 'post', version: 1, astJson: '{}', jsonSchema: '{}', registryJson: '{"fields":[]}', createdAt: now
    })
    await db.insert(schemaActive).values({ schemaKey: 'post', activeVersion: 1, updatedAt: now })
    await db.insert(schemaRole).values({ schemaKey: 'post', roleKey: 'anonymous', canRead: true })
    const publication = { schemaKey: 'post', schemaVersion: 1, ...dates }
    await db.insert(content).values({ ...publication, id: 'entry', status: 'draft', contentJson: '{}', publishedRevisionId: 'post-live' })
    await db.insert(publicationRevision).values({
      id: 'post-live', documentKind: 'content', documentId: 'entry', schemaKey: 'post',
      schemaVersion: 1, contentJson: '{}', createdAt: now
    })
    await db.insert(contentListing).values([
      { ...publication, contentId: 'entry', title: 'Public story', status: 'published', projectionScope: 'published' },
      { ...publication, contentId: 'entry', title: 'Private story', status: 'draft', projectionScope: 'working' }
    ])
    await db.insert(publicRoute).values({
      ...dates, documentKind: 'content', documentId: 'entry', schemaKey: 'post', routeKind: 'canonical', path: '/post/entry'
    })
    const body = { document, pageId: 'story' }
    const result = await request(body)
    expect(result.bodyDocumentHtml).toContain('Public story')
    expect(result.html).toContain('/branding/content-lists.css')
    expect(result.html).not.toContain('Private story')
    expect(result.html).not.toContain('<script')
    await db.update(schemaRole).set({ canRead: false })
    expect((await request(body)).html).not.toContain('Public story')
  })

  it('excludes unknown image references even from the projected draft document', async () => {
    const document = createLayoutDocumentFromPreset('grid', 'draft', 'New')
    document.version = LAYOUT_DOCUMENT_VERSION
    document.elements.push({ id: 'poster', type: 'image', region: 'header', order: 3, props: { assetId: 'missing-image', alt: 'Poster' } })
    const result = await request({ document })
    expect(JSON.stringify(result)).not.toContain('missing-image')
    expect(result.projection.diagnostics).toContainEqual(expect.objectContaining({ elementId: 'poster' }))
  })

  it('refuses withdrawn, deleted or unclaimed Pages even for a signed-in editor', async () => {
    await seedPage()
    const document = createLayoutDocumentFromPreset('blank', 'scratch', 'New')
    const body = { document, pageId: 'story' }
    await fixture.db.update(page).set({ status: 'deleted' }).where(eq(page.id, 'story'))
    await expect(request(body)).rejects.toMatchObject({ statusCode: 404 })
    await fixture.db.update(page).set({ status: 'draft', publishedRevisionId: null })
    await expect(request(body)).rejects.toMatchObject({ statusCode: 404 })
    await fixture.db.update(page).set({ publishedRevisionId: 'live' })
    await fixture.db.delete(publicRoute)
    await expect(request(body)).rejects.toMatchObject({ statusCode: 404 })
  })
})
