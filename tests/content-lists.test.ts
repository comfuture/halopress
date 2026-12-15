import { bindPageDocument, pageVariables } from '../shared/page-variables'
import { readFile } from 'node:fs/promises'
import { eq, sql } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { contentListSchema, contentLists, contentPreviewSchema } from '../shared/content-list'
import { normalizePageContent } from '../server/cms/page-content'
import { extractDocumentAssetIds } from '../server/cms/asset-refs'
import { prepareLists, validatePageLists } from '../server/cms/content-lists'
import { previewList, renderPageWithLists } from '../server/site/content-lists'
import { createStandalonePageRendering } from '../server/utils/standalone-document-renderer'
import { runMigrations } from '../server/utils/install'
import {
  asset, content, contentListing, contentSearchData, page, publicRoute, publicationRevision,
  schema, schemaActive, schemaRole, searchConfig, userRole
} from '../server/db/schema'
import { createTestSqliteDb } from './fixtures/sqlite'

const origin = 'https://reader.example'
const filter = { fieldId: 'desk', values: ['city', 'culture'] }
const list = contentListSchema.parse({
  id: 'latest', schemaKey: 'post', heading: 'Stories <today>', limit: 10, navigation: 'pages',
  filters: [filter],
  placements: [
    { id: 'ad', kind: 'banner', after: 3, assetId: 'promo', href: 'https://sponsor.test/', alt: 'Sponsor <name>' },
    { id: 'message', kind: 'text', after: 3, text: '<script>not real</script>' },
    { id: 'note', kind: 'page', after: 6, scope: 'each', pageId: 'feature' }
  ]
})
const node = { type: 'contentList', attrs: list }
const body = { id: 'news', content: { type: 'doc', content: [node] } }
const initial = new URL('/news?ref=home', origin)
const now = new Date('2026-01-02T10:00:00Z')
const times = { createdAt: now, updatedAt: now }
let fixture: Awaited<ReturnType<typeof createTestSqliteDb>>
let queries: string[]

async function seed() {
  const { db } = fixture
  await runMigrations(db)
  await db.insert(userRole).values({ roleKey: 'anonymous', title: 'Anonymous', level: 0 }).onConflictDoNothing()
  const fields = [{
    kind: 'enum', fieldId: 'desk', key: 'topic',
    enumValues: ['city', 'culture', 'arts'].map(value => ({ value, label: value.toUpperCase() })),
    search: { mode: 'exact_set', filterable: true }
  }]
  await db.insert(schema).values({
    schemaKey: 'post', version: 1, astJson: '{}', jsonSchema: '{}', registryJson: JSON.stringify({ fields }), createdAt: now
  })
  await db.insert(schemaActive).values({ schemaKey: 'post', activeVersion: 1, updatedAt: now })
  await db.insert(schemaRole).values({ schemaKey: 'post', roleKey: 'anonymous', canRead: true })
  await db.insert(searchConfig).values({
    schemaKey: 'post', fieldId: 'desk', fieldKey: 'topic', kind: 'enum', searchMode: 'exact_set', filterable: true
  })
  for (let i = 0; i < 24; i++) {
    const id = 'post-' + String(i).padStart(2, '0')
    const item = { schemaKey: 'post', schemaVersion: 1, ...times }
    await db.insert(content).values({ ...item, id, status: 'draft', contentJson: '{}', publishedRevisionId: id })
    await db.insert(publicationRevision).values({
      id, documentKind: 'content', documentId: id, schemaKey: 'post', schemaVersion: 1, contentJson: '{}', createdAt: now
    })
    await db.insert(contentListing).values([
      { ...item, contentId: id, title: id, status: 'published', projectionScope: 'published' },
      { ...item, contentId: id, title: 'PRIVATE', status: 'draft', projectionScope: 'working' }
    ])
    await db.insert(contentSearchData).values({
      contentId: id, fieldId: 'desk', text: i === 23 ? 'arts' : i % 2 ? 'city' : 'culture',
      projectionScope: 'published', dataType: 'text'
    })
    await db.insert(publicRoute).values({
      ...times, documentKind: 'content', documentId: id, schemaKey: 'post', routeKind: 'canonical', path: '/post/' + id
    })
  }
  await db.insert(page).values({ ...times, id: 'feature', contentJson: '{"draft":true}', publishedRevisionId: 'approved' })
  await db.insert(publicRoute).values({
    ...times, documentKind: 'page', documentId: 'feature', routeKind: 'canonical', path: '/daily'
  })
  await db.insert(publicationRevision).values({
    id: 'approved', documentKind: 'page', documentId: 'feature', createdAt: now,
    contentJson: JSON.stringify({ type: 'doc', content: [
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Published feature' }] }
    ] })
  })
  await db.insert(asset).values({
    id: 'promo', status: 'ready', kind: 'image', mimeType: 'image/webp', objectKey: 'a', sizeBytes: 1024, createdAt: now
  })
}

beforeEach(async () => {
  queries = []
  fixture = await createTestSqliteDb({ onQueryStart: ({ sql }) => {
    queries.push(sql)
  } })
  await seed()
  queries = []
})
afterEach(() => fixture.close())

describe('published Page lists', () => {
  it('binds embedded page text and filters to the parent URL exactly once', async () => {
    const { db } = fixture
    const child = { type: 'doc', content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'For {{username}} in {{tag}}' }] },
      { type: 'contentPreview', attrs: { id: 'child', schemaKey: 'post', filters: [{ fieldId: 'desk', variable: 'tag', values: [] }] } }
    ] }
    await db.update(publicationRevision).set({ contentJson: JSON.stringify(child) }).where(eq(publicationRevision.id, 'approved'))
    const url = new URL('/user/Alice?tag=arts&username=Bob', origin)
    const vars = pageVariables({ username: 'Alice' }, url.searchParams)
    const html = await renderPageWithLists(db, body, { origin }, url, vars)
    expect(html).toContain('For Alice in arts')
    expect(html).toContain('/post/post-23')
    expect(html).not.toContain('{{tag}}')
    const empty = await renderPageWithLists(db, body, { origin }, initial)
    expect(empty).not.toContain('/post/post-23')
    expect(empty).not.toContain('{{tag}}')
  })

  it('binds repeated query values to enum fields and fails closed for missing or unavailable options', async () => {
    const doc = { type: 'doc', content: [
      { type: 'contentPreview', attrs: { id: 'lead', schemaKey: 'post', filters: [{ fieldId: 'desk', variable: 'tag', values: [] }] } },
      { type: 'contentList', attrs: { id: 'results', schemaKey: 'post', filters: [{ fieldId: 'desk', variable: 'tag', values: [] }] } }
    ] }
    await validatePageLists(fixture.db, { id: 'tags', content: doc })
    const render = (search: string) => renderPageWithLists(fixture.db, {
      id: 'tags', content: bindPageDocument(doc, pageVariables({}, new URLSearchParams(search)))
    }, { origin }, initial)
    const html = await render('tag=city&tag=culture')
    expect(html).toContain('post-22')
    expect(html).toContain('post-21')
    expect(html).not.toContain('post-23')
    expect(html).toContain('/post?topic=city&amp;topic=culture')
    for (const query of ['', 'tag=', 'tag=bad', 'tag=city&tag=bad', 'tag=city&'.repeat(11)]) {
      const empty = await render(query)
      expect(empty).not.toContain('halo-story')
      expect(empty).not.toContain('halo-feed-more')
    }
  })

  it('applies optional filters and defaults consistently to previews, lists and More links', async () => {
    const feed = (fallback: 'skip' | string[]) => ({
      type: 'doc',
      content: ['contentPreview', 'contentList'].map(type => ({
        type,
        attrs: {
          id: type, schemaKey: 'post', heading: '{{tag | All stories}}',
          filters: [{ fieldId: 'desk', variable: 'tag', values: [], fallback }]
        }
      }))
    })
    const render = (fallback: 'skip' | string[], search = '') => renderPageWithLists(fixture.db, {
      id: 'news', content: bindPageDocument(feed(fallback), pageVariables({}, new URLSearchParams(search)))
    }, { origin }, initial)
    const all = await render('skip')
    expect(all).toContain('All stories')
    expect(all.match(/href="\/post\/post-23"/g)).toHaveLength(2)
    expect(all).toContain('href="/post"')
    const selected = await render(['city', 'culture'])
    expect(selected).not.toContain('/post/post-23')
    expect(selected).toContain('/post?topic=city&amp;topic=culture')
    expect(await render(['city'], 'tag=arts')).toContain('/post/post-23')
    expect(await render(['retired'], 'tag=arts')).toContain('/post/post-23')
    expect(await render('skip', 'tag=city')).not.toContain('/post/post-23')
    for (const input of ['tag=', 'tag=unknown', 'tag=city&tag=unknown', 'tag=city&'.repeat(11)]) {
      expect(await render('skip', input)).not.toContain('halo-story')
      expect(await render(['city'], input)).not.toContain('halo-story')
    }
    await expect(validatePageLists(fixture.db, { id: 'news', content: feed(['unknown']) })).rejects.toThrow('valid default')
  })

  it('backfills existing Desk and public thumbnails from their own revisions without replacing covers', async () => {
    const { db } = fixture
    const fields = [{ key: 'story', kind: 'richtext' }, { key: 'notes', kind: 'richtext' }]
    const image = (src: string) => ({ type: 'image', attrs: { src } })
    const document = (id: string) => JSON.stringify({
      notes: { type: 'doc', content: [image('/assets/later/raw')] },
      story: { type: 'doc', content: [
        image('https://tracker.example/assets/remote/raw'), image('/assets/sub/path/raw'),
        { type: 'column', content: [image('/assets/' + id + '/raw?rev=1#preview')] },
        image('/assets/second/raw')
      ] }
    })
    await db.update(schema).set({ registryJson: JSON.stringify({ fields }) }).where(eq(schema.schemaKey, 'post'))
    await db.update(content).set({ contentJson: document('draft') })
    await db.update(publicationRevision).set({ contentJson: document('front-1') }).where(eq(publicationRevision.id, 'post-23'))
    await db.update(publicationRevision).set({ contentJson: document('inline') }).where(eq(publicationRevision.id, 'post-22'))
    await db.update(contentListing).set({ image: '/assets/cover/raw' }).where(eq(contentListing.contentId, 'post-21'))
    const migration = await readFile(new URL('../server/db/migrations/0012_backfill_rich_text_listing_images.sql', import.meta.url), 'utf8')
    await db.run(sql.raw(migration))
    const rows = await db.select().from(contentListing)
    const thumbnail = (id: string, scope: string) => rows.find(row => row.contentId === id && row.projectionScope === scope)?.image
    expect(thumbnail('post-23', 'working')).toBe('/assets/draft/raw')
    expect(thumbnail('post-23', 'published')).toBe('/assets/front-1/raw')
    expect(thumbnail('post-20', 'published')).toBeNull()
    const page = { id: 'digest', content: { type: 'doc', content: [
      { type: 'contentPreview', attrs: { schemaKey: 'post', id: 'lead' } },
      { type: 'contentList', attrs: { schemaKey: 'post', id: 'next', skip: 1, limit: 3 } }
    ] } }
    const html = await renderPageWithLists(db, page, { origin }, initial)
    expect(html.match(/src="[^"]+"/g)).toEqual(['src="/assets/front-1/raw"', 'src="/assets/inline/raw"', 'src="/assets/cover/raw"'])
  })

  it('validates typed settings and round trips nested Page lists with safe portable fallbacks', async () => {
    const document = { type: 'doc', content: [{ type: 'columns', content: [
      { type: 'column', content: [node] },
      { type: 'column', content: [{ type: 'paragraph' }] }
    ] }] }
    expect(normalizePageContent(document, { mode: 'publish' })).toEqual(document)
    expect(contentLists(document)).toEqual([list])
    expect(extractDocumentAssetIds(document)).toEqual(['promo'])
    expect(createStandalonePageRendering(document, { origin }).html).toContain('Open the published page')
    const rendered = await renderPageWithLists(fixture.db, { id: 'news', content: document }, { origin }, initial)
    expect(rendered).toContain('halo-columns')
    expect(rendered).toContain('data-feed="latest"')
    expect(() => normalizePageContent({ type: 'doc', content: [node, node] })).toThrow(/unique/)
    expect(contentListSchema.safeParse({ ...list, limit: 200 }).success).toBe(false)
    expect(contentListSchema.safeParse({ ...list, component: 'anything' }).success).toBe(false)
    expect(contentListSchema.safeParse({ ...list, placements: [{ ...list.placements[0], href: 'javascript:alert(1)' }] }).success).toBe(false)
  })

  it('selects a filtered preview and a separate four-story slice, including Previous', async () => {
    const preview = { type: 'contentPreview', attrs: { schemaKey: 'post', id: 'lead', filters: [filter] } }
    const later = { ...list, skip: 1, limit: 4, placements: [] }
    const mixed = { id: 'page', content: { type: 'doc', content: [preview, { ...node, attrs: later }] } }
    const { db } = fixture
    await db.update(contentListing).set({ image: '/assets/cover/raw' }).where(eq(contentListing.contentId, 'post-22'))
    await db.update(publicationRevision).set({ contentJson: JSON.stringify({
      body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Body <excerpt>' }] }] }
    }) }).where(eq(publicationRevision.id, 'post-22'))
    await validatePageLists(db, mixed)
    const html = await renderPageWithLists(db, mixed, { origin }, initial)
    expect(html).toContain('data-display="preview"')
    expect(html).toContain('src="/assets/cover/raw"')
    expect(html).toContain('Body &lt;excerpt&gt;')
    expect(html.match(/<strong>post-..</g)).toEqual([22, 21, 20, 19, 18].map(n => '<strong>post-' + n + '<'))
    for (const order of ['asc', 'desc'] as const) {
      const source = { ...later, order }
      const first = await (await prepareLists(db, mixed, initial)).query(source, false)
      const second = await (await prepareLists(db, mixed, new URL(first.next!, initial))).query(source, false)
      const back = await (await prepareLists(db, mixed, new URL(second.previous!, initial))).query(source, false)
      expect([...first.items, ...second.items].map(row => row.contentId)).toEqual(Array.from({ length: 8 }, (_, i) =>
        'post-' + String(order === 'asc' ? i + 1 : 21 - i).padStart(2, '0')))
      expect(back.items).toEqual(first.items)
      expect(back.previous).toBeUndefined()
    }
    expect(contentPreviewSchema.safeParse({ ...preview.attrs, limit: 2 }).success).toBe(false)
    expect(contentPreviewSchema.safeParse({ ...preview.attrs, skip: -1 }).success).toBe(false)
    expect(contentListSchema.safeParse({ ...later, skip: 1001 }).success).toBe(false)
  })

  it('inserts after filtering and paging, preserving all IDs on tied dates and back navigation', async () => {
    await validatePageLists(fixture.db, body)
    let url = initial
    const results: string[] = []
    let previous = ''
    for (const count of [10, 10, 3]) {
      const ctx = await prepareLists(fixture.db, body, url)
      const page = await ctx.query(list, false)
      expect(page.items).toHaveLength(count)
      results.push(...page.items.map(row => row.contentId))
      const html = await renderPageWithLists(fixture.db, body, { origin }, url)
      expect(html).not.toContain('PRIVATE')
      expect(html).not.toContain('post-23')
      expect(html).not.toContain('<h1')
      expect(html.includes('Published feature')).toBe(count >= 6)
      expect(html.includes('Advertisement')).toBe(results.length === 10)
      if (results.length === 10) {
        expect(html).toContain('Stories &lt;today&gt;')
        expect(html).toContain('CITY')
        expect(html).toContain('&lt;script&gt;not real&lt;/script&gt;')
        expect(html.indexOf('post-20')).toBeLessThan(html.indexOf('Advertisement'))
        expect(html.indexOf('Advertisement')).toBeLessThan(html.indexOf('post-19'))
        expect(html).toContain('rel="sponsored noopener noreferrer"')
      }
      if (page.previous) previous = page.previous
      if (page.next) {
        expect(page.next).toContain('ref=home')
        url = new URL(page.next, initial)
      }
    }
    expect(results).toEqual(Array.from({ length: 23 }, (_, i) => 'post-' + String(22 - i).padStart(2, '0')))
    const back = await prepareLists(fixture.db, body, new URL(previous, initial))
    expect((await back.query(list, false)).items.map(row => row.contentId)).toEqual(results.slice(10, 20))
    await expect(back.query({ ...list, order: 'asc' }, false)).rejects.toThrow(/cursor/)
  })

  it('shares metadata and identical queries across a mixed Page, generates repeated keys and resolves Page links', async () => {
    const feed = { ...list, navigation: 'more' as const, placements: [] }
    const mixed = { ...body, content: { type: 'doc', content: [feed, { ...feed, id: 'b', morePageId: 'feature' }].map(attrs => ({ type: 'contentList', attrs })) } }
    const html = await renderPageWithLists(fixture.db, mixed, { origin }, initial)
    expect(html).toContain('/post?topic=city&amp;topic=culture')
    expect(html).toContain('href="/daily"')
    expect(queries.length).toBeLessThanOrEqual(6)
    expect(queries.filter(sql => sql.includes('join "content"'))).toHaveLength(1)
  })

  it('accepts repeated enum choices in exact mode and uses the collection option length limit', async () => {
    const { db } = fixture
    await db.update(searchConfig).set({ searchMode: 'exact' })
    await validatePageLists(db, body)
    const preview = await previewList(db, list, { origin })
    expect(preview).toContain('post-22')
    expect(preview).toContain('post-21')
    expect(preview).not.toContain('post-23')
    const accepts = (size: number) => contentListSchema.safeParse({
      ...list, schemaKey: '1news', filters: [{ ...filter, values: ['가'.repeat(size)] }]
    }).success
    expect(accepts(256)).toBe(true)
    expect(accepts(257)).toBe(false)
  })

  it('rechecks embedded sources at publication without inspecting More destinations', async () => {
    const { db } = fixture
    const broken = { ...list, filters: [{ ...filter, values: ['removed'] }], placements: [] }
    await db.update(publicationRevision).set({ contentJson: JSON.stringify({
      type: 'doc', content: [{ ...node, attrs: broken }]
    }) }).where(eq(publicationRevision.id, 'approved'))
    await expect(validatePageLists(db, body)).rejects.toThrow(/valid options/)
    const link = { ...list, navigation: 'more', morePageId: 'feature', placements: [] }
    await expect(validatePageLists(db, {
      ...body, content: { type: 'doc', content: [{ ...node, attrs: link }] }
    })).resolves.toBeUndefined()
  })

  it('scopes nested heading IDs to each embedding path through a repeated Page', async () => {
    const { db } = fixture
    await db.insert(page).values({ ...times, id: 'insert', contentJson: '{}', publishedRevisionId: 'embedded' })
    await db.insert(publicRoute).values({
      ...times, documentKind: 'page', documentId: 'insert', routeKind: 'canonical', path: '/insert'
    })
    await db.insert(publicationRevision).values({
      id: 'embedded', documentKind: 'page', documentId: 'insert', createdAt: now,
      contentJson: JSON.stringify(body.content)
    })
    const placements = [1, 2].map(after => ({ id: 'slot-' + after, kind: 'page', pageId: 'insert', after }))
    const root = { ...body, content: { type: 'doc', content: [{ ...node, attrs: { ...list, placements } }] } }
    const html = await renderPageWithLists(db, root, { origin }, initial)
    const ids = Array.from(html.matchAll(/id="(insert-[^"]+)"/g), match => match[1])
    expect(ids).toHaveLength(2)
    expect(new Set(ids).size).toBe(2)
  })

  it('rejects unpublishable references and omits withdrawn inserts without exposing private content', async () => {
    const { db } = fixture
    await db.update(publicationRevision).set({ contentJson: JSON.stringify(body.content) }).where(eq(publicationRevision.id, 'approved'))
    await expect(validatePageLists(db, body)).rejects.toThrow(/circular/)
    await db.update(page).set({ publishedRevisionId: null })
    await expect(validatePageLists(db, body)).rejects.toThrow(/published Page/)
    expect(await renderPageWithLists(db, body, { origin }, initial)).toContain('/post/post-22')
    await db.update(schemaRole).set({ canRead: false })
    await expect(validatePageLists(db, { ...body, content: { type: 'doc', content: [
      { ...node, attrs: { ...list, placements: [] } }
    ] } })).rejects.toThrow(/publicly readable/)
    expect(await renderPageWithLists(db, body, { origin }, initial)).not.toContain('/post/post-22')
  })

  it('previews the same filtered fragment as the published reader and tracks publication changes', async () => {
    const { db } = fixture
    const preview = await previewList(db, list, { origin })
    const html = await renderPageWithLists(db, body, { origin }, new URL('/news', origin))
    // Page-scoped cursors and heading anchors differ between preview and the published Page.
    const entries = (value: string) => value.match(/href="\/post\/post-\d+"/g)
    expect(entries(html)).toHaveLength(10)
    expect(entries(html)).toEqual(entries(preview))
    expect(preview).toContain('Published feature')
    expect(preview).toContain('Advertisement')
    await db.update(content).set({ publishedRevisionId: null }).where(eq(content.id, 'post-22'))
    await db.update(contentSearchData).set({ text: 'arts' }).where(eq(contentSearchData.contentId, 'post-21'))
    await db.update(asset).set({ status: 'uploading' })
    const next = await renderPageWithLists(db, body, { origin }, initial)
    expect(next).not.toContain('post-22')
    expect(next).not.toContain('post-21')
    expect(next).not.toContain('Advertisement')
    expect(next).toContain('post-20')
    await expect(previewList(db, list, { origin })).rejects.toThrow(/ready image/)
  })

  it('retains the other list cursor on failure and isolates incompatible selections', async () => {
    const { db } = fixture
    const first = await prepareLists(db, body, initial)
    const url = new URL((await first.query(list, false)).next!, initial)
    const other = { ...list, id: 'other', filters: [{ ...filter, values: ['removed'] }] }
    const mixed = { ...body, content: { type: 'doc', content: [node, { ...node, attrs: other }] } }
    await expect(validatePageLists(db, mixed)).rejects.toThrow(/valid options/)
    const rendered = await renderPageWithLists(db, mixed, { origin }, url)
    expect(rendered).toContain('temporarily unavailable')
    expect(rendered).toContain('list.latest=')
    expect(rendered).toContain('post-12')
    expect(rendered).not.toContain('post-22')
    expect(rendered).not.toContain('post-23')
  })
})
