export const KEYWORD_SEARCH_CONTRACT_VERSION = 2 as const
export const KEYWORD_SEARCH_MAX_FILTERS = 4
export type KeywordSearchFilter =
  | { fieldId: string, op: 'exact', value: string | number }
  | { fieldId: string, op: 'exact_set', values: Array<string | number> }
  | { fieldId: string, op: 'range', min?: number, max?: number }
export type KeywordSearchRequest = {
  contractVersion: typeof KEYWORD_SEARCH_CONTRACT_VERSION
  query: string
  operator: 'all' | 'any'
  schemaKeys: string[]
  filters: KeywordSearchFilter[]
  limit: number
  cursor: string | null
}
export type KeywordSearchResult = {
  id: string
  schemaKey: string
  schemaVersion: number
  title: string | null
  description: string | null
  image: string | null
  to: string
}
export type KeywordSearchResponse = {
  contractVersion: typeof KEYWORD_SEARCH_CONTRACT_VERSION
  items: KeywordSearchResult[]
  nextCursor: string | null
}
