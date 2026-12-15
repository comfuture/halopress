import { contentLists } from '../../../shared/content-list'
import { getSchema } from '@tiptap/core'
import { createPageProfile } from '../profiles'

let pageSchema: ReturnType<typeof getSchema> | undefined

export function pageValidationError(value: unknown, publish = false): string | undefined {
  try {
    contentLists(value)
  } catch (error) {
    return error instanceof Error ? error.message : 'Invalid Content List.'
  }
  pageSchema ??= getSchema(createPageProfile().readOnlyExtensions)
  try {
    const doc = pageSchema.nodeFromJSON(value)
    doc.check()
    if (doc.type !== pageSchema.topNodeType) return 'Invalid page document.'
    if (publish) {
      let pending = false
      doc.descendants(node => {
        if (node.type.name === 'imageUpload') pending = true
        return !pending
      })
      if (pending) return 'Page has an unfinished image upload.'
    }
  } catch {
    return 'Page contains invalid or unsupported content.'
  }
}
