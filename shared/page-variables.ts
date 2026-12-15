import { feedSchema, type ContentList } from './content-list'
import { routeVariableName } from './public-routing'

const token = /\{\{\s*((?:(?:query|path)\.)?[A-Za-z][A-Za-z0-9_-]{0,63})\s*(?:\|([^{}\r\n]*))?\}\}/g

export function pageVariables(path: Record<string, string> = {}, query = new URLSearchParams()) {
  const values = new Map<string, string[]>()
  for (const [name, value] of query) {
    if (!routeVariableName.test(name)) continue
    const key = 'query.' + name
    const items = values.get(key) ?? []
    items.push(value)
    values.set(key, items)
    values.set(name, items)
  }
  for (const [name, value] of Object.entries(path)) {
    // An unfilled path sample in Desk is absent, but still owns its name.
    if (!value) {
      values.delete(name)
      continue
    }
    values.set('path.' + name, [value])
    values.set(name, [value])
  }
  return values
}

export type PageVariables = ReturnType<typeof pageVariables>

export function variableText(text: string, vars: PageVariables) {
  return text.replace(token, (_, name: string, fallback?: string) => {
    const values = vars.get(name)
    if (!values) return fallback?.trim() ?? ''
    return values.length <= 10 ? values.join(', ').slice(0, 512) : ''
  })
}

export function bindList(list: ContentList, vars: PageVariables): ContentList {
  return {
    ...list,
    heading: variableText(list.heading, vars).slice(0, 120),
    filters: list.filters.flatMap((filter) => {
      if (!filter.variable) return filter
      const input = vars.get(filter.variable)
      // A present but malformed query must never broaden the result set.
      if (!input && filter.fallback === 'skip') return []
      const values = input ?? (Array.isArray(filter.fallback) ? filter.fallback : [])
      const valid = values.length <= 10 && values.every(v => v.length && v.length <= 256)
      return { ...filter, values: valid ? [...new Set(values)] : [] }
    })
  }
}

const labels = new Set(['heading', 'title', 'headline', 'description', 'label', 'quote', 'author', 'role', 'company', 'name', 'alt', 'question', 'answer'])

function bindLabels(props: Record<string, unknown>, vars: PageVariables): Record<string, unknown> {
  return Object.fromEntries(Object.entries(props).map(([key, value]) => {
    if (labels.has(key) && typeof value === 'string') {
      return [key, variableText(value, vars).slice(0, ['description', 'answer', 'quote'].includes(key) ? 5000 : 500)]
    }
    if (['items', 'links', 'features'].includes(key) && Array.isArray(value)) {
      return [key, value.map(item => item && typeof item === 'object' ? bindLabels(item, vars) : item)]
    }
    return [key, value]
  }))
}

// Transform only display text and typed feed values before the normal rendering
// and escaping pipeline. Never interpret input as markup, a URL or a node type.
export function bindPageDocument(value: unknown, vars: PageVariables, depth = 0): unknown {
  if (!value || typeof value !== 'object' || depth > 64) return value
  const node = value as { type?: string, text?: string, content?: unknown[], attrs?: Record<string, unknown> }
  if (node.type === 'codeBlock') return value
  if (node.type === 'text' && typeof node.text === 'string') return { ...node, text: variableText(node.text, vars) }
  if (node.type === 'pageBlock' && node.attrs?.props && typeof node.attrs.props === 'object') {
    return { ...node, attrs: { ...node.attrs, props: bindLabels(node.attrs.props as Record<string, unknown>, vars) } }
  }
  if ((node.type === 'contentList' || node.type === 'contentPreview') && node.attrs) {
    const parsed = feedSchema(node.type).safeParse(node.attrs)
    if (parsed.success) return { ...node, attrs: bindList(parsed.data, vars) }
  }
  if (!Array.isArray(node.content)) return value
  return { ...node, content: node.content.map(child => bindPageDocument(child, vars, depth + 1)) }
}
