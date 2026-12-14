type Collection = { schemaKey: string, title?: string, activeVersion: number }

export function useDeskCollections() {
  const { data, pending, error, refresh } = useFetch<{ items: Collection[] }>('/api/schema/list', {
    key: 'desk-collections', dedupe: 'defer'
  })
  return { collections: computed(() => data.value?.items ?? []), pending, error, refresh }
}
