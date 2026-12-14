// The editor, preview and static HTML use the same finite set of presentation options.
export const calloutTones = ['note', 'tip', 'warning'] as const
export const columnCounts = [2, 3, 4, 5, 6] as const

// The number of child nodes is the only source of truth for desktop layout.
export function narrowColumns(value: unknown, count: number) {
  if (value === null) return null
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= count ? value : 1
}

export const columnRatios = ['even', 'wideLeft', 'wideRight'] as const

export function calloutTone(value: unknown) {
  return calloutTones.find(tone => tone === value) ?? 'note'
}

export function columnRatio(value: unknown) {
  return columnRatios.find(ratio => ratio === value) ?? 'even'
}

export const compositionTags = {
  segment: 'segment',
  card: 'article',
  cardActions: 'div',
  callout: 'aside',
  disclosure: 'details',
  disclosureTitle: 'summary',
  columns: 'div',
  column: 'div'
} as const

export type CompositionNode = keyof typeof compositionTags

export function isComposition(type: string): type is CompositionNode {
  return Object.hasOwn(compositionTags, type)
}

export function compositionClass(type: CompositionNode) {
  if (type === 'card' || type === 'segment') return 'halo-box'
  if (type === 'cardActions') return 'halo-card-actions'
  if (type !== 'disclosureTitle') return `halo-${type}`
}

export function validComposition(type: CompositionNode, content: unknown, parent: string) {
  if (type === 'cardActions') return parent === 'card'
  if (type === 'disclosureTitle') return parent === 'disclosure'
  if (!Array.isArray(content) || !content.length) return false
  if (type === 'columns') return columnCounts.some(count => count === content.length)
    && content.every(child => child?.type === 'column' && Array.isArray(child.content) && child.content.length)
  if (type === 'column' && parent !== 'columns') return false
  if (type === 'disclosure' && (content.length < 2 || content[0]?.type !== 'disclosureTitle')) return false
  return content.every((child, index) => (index === 0 && type === 'disclosure')
    || (type === 'card' && index > 0 && index === content.length - 1 && child?.type === 'cardActions')
    || ['paragraph', 'heading', 'blockquote', 'bulletList', 'orderedList', 'taskList', 'codeBlock',
      'contentList', 'contentPreview', 'image', 'horizontalRule', 'table', 'segment', 'card', 'callout', 'disclosure', 'columns'].includes(child?.type))
}
