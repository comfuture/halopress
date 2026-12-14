// Structural children cannot escape their parent, even for hand-written API input.
const children = {
  table: ['tableRow'],
  tableRow: ['tableHeader', 'tableCell'],
  tableHeader: ['paragraph'],
  tableCell: ['paragraph'],
  taskList: ['taskItem'],
  taskItem: ['paragraph']
} as const

export type StructuredNode = keyof typeof children

export function isStructuredNode(type: string): type is StructuredNode {
  return Object.hasOwn(children, type)
}

export function acceptsChild(parent: string, type: string) {
  if (isStructuredNode(parent)) return (children[parent] as readonly string[]).includes(type)
  return !isStructuredNode(type) || type === 'table' || type === 'taskList'
}

export function cellSpan(value: unknown) {
  return typeof value === 'number' && Number.isInteger(value) && value > 1 && value <= 100 ? value : undefined
}

// Validate the finite structural levels before emitting a table or list.
// Paragraph contents still go through the normal inline rules and limits.
export function validStructure(type: 'table' | 'taskList', content: unknown) {
  let remaining = 2000
  function valid(parent: StructuredNode, items: unknown): boolean {
    return Array.isArray(items) && items.length > 0 && items.every((child) => {
      if (--remaining < 0 || typeof child?.type !== 'string' || !acceptsChild(parent, child.type)) return false
      return child.type === 'paragraph' || valid(child.type, child.content)
    })
  }
  return valid(type, content)
}
