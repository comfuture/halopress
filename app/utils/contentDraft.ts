type DraftField = { key: string, kind: string, system?: boolean }

export function contentDraft(fields: DraftField[] = [], source: Record<string, any> = {}) {
  const draft = { ...source }
  for (const { key, kind, system } of fields) {
    if (system) continue
    const value = draft[key]
    if (kind === 'richtext' && (value == null || (value.type === 'doc' && value.content?.length === 0))) {
      draft[key] = { type: 'doc', content: [{ type: 'paragraph' }] }
    }
    if (kind === 'asset_list' && value == null) draft[key] = []
  }
  return draft
}
