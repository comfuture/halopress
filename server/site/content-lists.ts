import type { PageVariables } from '../../shared/page-variables'
import { createHash } from 'node:crypto'
import { contentLists, type ContentList, type ContentPlacement } from '../../shared/content-list'
import { createPortablePageRenderingForStandaloneV2, escapePortableHtml as escape } from '../../shared/portable-content'
import { publicPathToHref } from '../../shared/public-routing'
import { prepareLists } from '../cms/content-lists'
import type { Db } from '../db/db'
import type { StandaloneOptions } from '../utils/standalone-document-renderer'

type Context = Awaited<ReturnType<typeof prepareLists>>
type Result = Awaited<ReturnType<Context['query']>>
type RenderOptions = StandaloneOptions & { headingIdPrefix?: string }
type Body = { id: string, content: unknown }

export type ListStory = Pick<Result['items'][number], 'path' | 'title' | 'description' | 'category' | 'image' | 'createdAt'>

export function renderListStory(row: ListStory) {
  const imagePath = row.image && /^\/assets\/[\w-]+\/raw$/.test(row.image) && row.image
  const image = imagePath ? `<img loading="lazy" src="${escape(imagePath)}" alt="">` : ''
  const date = row.createdAt.toISOString().slice(0, 10)
  return `<a class="halo-story" href="${escape(publicPathToHref(row.path))}">${image}<div>
    <small>${row.category ? escape(row.category) + ' · ' : ''}<time datetime="${date}">${date}</time></small>
    <strong>${escape(row.title || 'Untitled')}</strong>${row.description ? `<p>${escape(row.description)}</p>` : ''}
  </div></a>`
}

function banner(slot: Extract<ContentPlacement, { kind: 'banner' }>) {
  const image = `<img class="halo-feed-ad" src="/assets/${slot.assetId}/raw" loading="lazy" alt="${escape(slot.alt)}">`
  const media = slot.href
    ? `<a href="${escape(slot.href)}" rel="${slot.sponsored ? 'sponsored ' : ''}noopener noreferrer">${image}</a>`
    : image
  return (slot.sponsored ? '<small>Advertisement</small>' : '') + media
}

export function renderListShell(list: ContentList, body: string, embedded: boolean) {
  const heading = list.heading ? `<h2>${escape(list.heading)}</h2>` : ''
  const attrs = embedded ? '' : ` id="feed-${list.id}" data-feed="${list.id}" tabindex="-1"`
  return `<section class="halo-feed" data-display="${list.display}"${attrs} aria-label="${escape(list.heading || 'Stories')}">
    <div class="halo-feed-head">${heading}</div>${body}</section>`
}

function controls(result: Result, list: ContentList) {
  const { previous, next, more } = result
  if (list.navigation === 'more' && more) return `<a class="halo-feed-more" href="${escape(more)}">More →</a>`
  if (!previous && !next) return ''
  return `<nav aria-label="Pagination">
    ${previous ? `<a data-feed-page rel="prev" href="${escape(previous)}">← Previous</a>` : ''}
    ${next ? `<a data-feed-page rel="next" href="${escape(next)}">Next →</a>` : ''}
  </nav>`
}

async function renderList(ctx: Context, list: ContentList, options: RenderOptions, path: string[], preview: boolean) {
  const embedded = path.length > 1
  const result = await ctx.query(list, embedded)
  const rows: string[] = []
  for (const [index, row] of result.items.entries()) {
    rows.push(renderListStory(row))
    for (const slot of list.placements) {
      if (slot.after !== index + 1 || (slot.scope === 'first' && result.previous)) continue
      let html = ''
      if (slot.kind === 'text') html = `<p>${escape(slot.text)}</p>`
      if (slot.kind === 'banner' && ctx.assets.has(slot.assetId)) html = banner(slot)
      if (slot.kind === 'page' && path.length <= 3 && !path.includes(slot.pageId)) {
        const target = ctx.pages.get(slot.pageId)
        if (target?.content) {
          const prefix = 'insert-' + createHash('sha256').update(JSON.stringify([options.headingIdPrefix, path, list.id, slot.id])).digest('hex').slice(0, 24)
          html = await renderBody(ctx, target, { ...options, headingIdPrefix: prefix }, [...path, target.id], preview)
          html = html.replace(/<(\/?)(h1)(?=[ >])/g, '<$1h2')
        }
      }
      if (html) rows.push(`<aside class="halo-feed-insert" data-kind="${slot.kind}">${html}</aside>`)
    }
  }
  const content = rows.length
    ? `<div class="halo-feed-body">${rows.join('')}</div>`
    : '<p role="status">No stories yet.</p>'
  return renderListShell(list, content + controls(result, list), embedded)
}

async function renderBody(ctx: Context, body: Body, options: RenderOptions, path: string[], preview: boolean) {
  const fragments = new Map<string, string>()
  for (const list of contentLists(body.content)) {
    try {
      fragments.set(list.id, await renderList(ctx, list, options, path, preview))
    } catch (error) {
      if (preview) throw error
      const invalid = error instanceof Error && error.message === 'Invalid Content List cursor'
      const text = invalid ? 'Invalid page.' : 'Stories are temporarily unavailable.'
      const retry = invalid ? 'Start over' : 'Retry'
      fragments.set(list.id, renderListShell(list, `<p role="status">${text} <a${path.length === 1 ? ' data-feed-reset' : ''} href="${escape(ctx.resetHref(list))}">${retry}</a></p>`, path.length > 1))
    }
  }
  return createPortablePageRenderingForStandaloneV2(body.content, options, fragments).html
}

export async function renderPageWithLists(db: Db, body: Body, options: StandaloneOptions, url: URL, variables?: PageVariables) {
  if (!contentLists(body.content).length) return createPortablePageRenderingForStandaloneV2(body.content, options).html
  const ctx = await prepareLists(db, body, url, false, variables)
  return renderBody(ctx, body, options, [body.id], false)
}

export async function previewList(db: Db, list: ContentList, options: StandaloneOptions, variables?: PageVariables) {
  const body = { id: 'preview', content: { type: 'doc', content: [{ type: 'contentList', attrs: list }] } }
  const ctx = await prepareLists(db, body, new URL(options.origin), true, variables)
  return renderList(ctx, list, options, [body.id], true)
}
