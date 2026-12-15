import { describe, it, expect } from 'vitest'
import { parseCollectionQuery, collectionHref } from '../shared/collection-filters'
import { resolveCollectionDesign, collectionDesigns } from '../shared/collection-design'
import { resolvedMenuNavigationItems } from '../app/utils/site-presentation'

const fields = ['topic', 'region', 'q', 'utm_source', 'single'].map((key, index) => ({
  key,
  fieldId: 'field-' + index,
  kind: 'enum',
  enumValues: ['foo', 'bar', 'seoul', 'foo,bar', '서울', 'a+b & c', 'x/y?'].map(value => ({ value, label: 'Label ' + value })),
  search: { filterable: true, mode: key === 'single' ? 'exact' as const : 'exact_set' as const }
}))
const parse = (query: string) => parseCollectionQuery(fields, new URLSearchParams(query))

describe('automatic collection URLs', () => {
  it('combines exact sets across fields and preserves literal values', () => {
    const result = parse('topic=foo&region=seoul&topic=bar&topic=foo')
    expect(result.filters).toEqual([
      { op: 'exact_set', fieldId: 'field-1', values: ['seoul'] },
      { op: 'exact_set', fieldId: 'field-0', values: ['bar', 'foo'] }
    ])
    expect(collectionHref('article', result.selections)).toBe('/article?region=seoul&topic=bar&topic=foo')
    expect(parse('single=foo&single=bar').filters).toEqual([{ op: 'exact_set', fieldId: 'field-4', values: ['bar', 'foo'] }])
    expect(parse('topic=bar,foo').selections.topic).toEqual(['bar', 'foo'])
    expect(parse('topic=foo,bar').selections.topic).toEqual(['foo,bar'])
    const href = collectionHref('article', { topic: ['서울', 'a+b & c', 'x/y?'], q: ['foo'], utm_source: ['bar'] }, { q: 'word', utm_source: 'external' })
    const decoded = parse(href.slice(href.indexOf('?')))
    expect(decoded.selections).toEqual({ topic: ['a+b & c', 'x/y?', '서울'], q: ['foo'], utm_source: ['bar'] })
    expect(decoded.extras).toEqual({ q: 'word', utm_source: 'external' })
  })

  it('rejects invalid or ambiguous filters as a whole', () => {
    for (const query of ['topic=', 'topic=foo&topic=unknown', 'some=foo', 'q=a&q=b', 'topic=foo&region=foo&f.q=foo&single=foo&f.utm_source=bar']) {
      expect(() => parse(query)).toThrow()
    }
    expect(() => parseCollectionQuery([{ ...fields[0]!, search: { filterable: false } }], new URLSearchParams('topic=foo'))).toThrow()
  })

  it('indicates selected children and their parent without activating partial matches', () => {
    const menu = resolvedMenuNavigationItems({
      version: 1,
      items: [{ id: 'a', label: 'Topics', value: 'a', to: '/', children: ['foo', 'bar', 'f'].map(value => ({
        id: value, label: value, value, to: '/article?topic=' + value
      })) }, { id: 'all', label: 'All', value: 'all', to: '/article', children: [] }]
    }, '/article?topic=bar&topic=foo&region=seoul')
    expect(menu[0]?.active).toBe(true)
    expect(menu[1]?.active).toBe(false)
    expect(menu[0]?.children?.map(item => item.active)).toEqual([true, true, false])
    expect(menu[0]?.children?.[0]?.external).toBe(false)
  })

  it('inherits defaults for a single option and validates design limits', () => {
    const designs = collectionDesigns.parse({
      defaults: { image: true, order: 'asc', pageSize: 20 },
      overrides: [{ fieldId: 'stable', value: 'foo', design: { template: 'blog', order: 'desc' } }]
    })
    expect(resolveCollectionDesign(designs, 'stable', 'foo')).toEqual({ image: true, pageSize: 20, template: 'blog', order: 'desc' })
    expect(resolveCollectionDesign(designs, 'other', 'foo')).toEqual(designs.defaults)
    expect(() => collectionDesigns.parse({ ...designs, defaults: { pageSize: 999 } })).toThrow()
  })
})
