import { collectionKeywordFilterFields, collectionKeywordFilters } from './collection-keyword-search'
import type { CollectionKeywordSearchField } from './collection-keyword-search'
import { KEYWORD_SEARCH_MAX_FILTERS, type KeywordSearchFilter } from './keyword-search'
import { publicPathLookupKey, publicPathToHref } from './public-routing'

const controls = new Set(['cursor', 'pageSize', 'order', 'q'])
const isTracking = (key: string) => /^(utm_[\w]+|gclid|fbclid|msclkid)$/i.test(key)

export function collectionQueryKey(key: string) {
  return controls.has(key) || isTracking(key) || key in Object.prototype ? 'f.' + key : key
}

export type CollectionSelections = Record<string, string[]>

export function collectionHref(schemaKey: string, selections: CollectionSelections = {}, extras: Record<string, string> = {}) {
  const path = publicPathToHref(publicPathLookupKey('/' + schemaKey, { allowReserved: true }))
  const query = new URLSearchParams()
  for (const key of Object.keys(selections).sort()) {
    for (const value of [...new Set(selections[key])].sort()) query.append(collectionQueryKey(key), value)
  }
  for (const key of Object.keys(extras).sort()) {
    if (extras[key] && (controls.has(key) || isTracking(key))) query.append(key, extras[key]!)
  }
  return query.size ? path + '?' + query.toString() : path
}

export class CollectionFilterError extends Error {}

export function parseCollectionQuery(fields: CollectionKeywordSearchField[], query: URLSearchParams) {
  const enabled = collectionKeywordFilterFields(fields)
  const byKey = new Map(enabled.map(field => [collectionQueryKey(field.key), field]))
  const filters: KeywordSearchFilter[] = []
  const extras: Record<string, string> = {}
  const selections: CollectionSelections = Object.create(null)
  const labels: string[] = []
  for (const key of [...new Set(query.keys())].sort()) {
    const raw = query.getAll(key)
    if (controls.has(key) || isTracking(key)) {
      if (raw.length !== 1) throw new CollectionFilterError('Repeated collection control')
      extras[key] = raw[0]!
      continue
    }
    const field = byKey.get(key)
    if (!field) throw new CollectionFilterError('Unknown or unavailable filter')
    if (filters.length >= KEYWORD_SEARCH_MAX_FILTERS) throw new CollectionFilterError('Too many filters')
    const options = new Map(field.enumValues?.map(option => [option.value, option.label || option.value]))
    const values = [...new Set(raw.flatMap(value =>
      options.has(value) || field.search?.mode !== 'exact_set' ? [value] : value.split(',').map(part => part.trim())
    ))].sort()
    if (values.length > 10 || values.some(value => !value.trim() || value.length > 256)) {
      throw new CollectionFilterError('Invalid selection or too many options')
    }
    if (field.search?.mode !== 'exact_set' && values.length !== 1) {
      throw new CollectionFilterError('This filter allows only one option')
    }
    if (field.kind === 'enum') {
      if (values.some(value => !options.has(value))) throw new CollectionFilterError('Unknown filter option')
      filters.push(field.search?.mode === 'exact_set'
        ? { fieldId: field.fieldId, op: 'exact_set', values }
        : { fieldId: field.fieldId, op: 'exact', value: values[0]! })
    } else {
      const [filter] = collectionKeywordFilters([field], { [field.key]: values })
      if (!filter || (filter.op === 'exact_set' && filter.values.length !== values.length)) {
        throw new CollectionFilterError('Invalid filter')
      }
      filters.push(filter)
    }
    selections[field.key] = values
    labels.push(...values.map(value => options.get(value) ?? value))
  }
  return { filters, selections, extras, labels }
}
