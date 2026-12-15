type CreateOptions = {
  endpoint: string
  destination: string
  snapshot: () => Record<string, unknown>
  validate?: () => Promise<boolean>
}

// A failed publish leaves a real draft. Continue on its edit route so retry
// cannot create a second document.
export function useCreateDocument(options: CreateOptions) {
  const toast = useToast()
  const action = ref<'save' | 'publish' | null>(null)
  const baseline = stableStringify(options.snapshot())
  const isDirty = computed(() => stableStringify(options.snapshot()) !== baseline)
  const { allowNextNavigation } = useUnsavedNavigationGuard(isDirty)

  async function create(intent: 'save' | 'publish') {
    if (action.value || !isDirty.value) return
    action.value = intent
    try {
      if (options.validate && !await options.validate()) {
        toast.add({ title: 'Check the highlighted fields', color: 'error' })
        return
      }
      const body = options.snapshot()
      const created = await $fetch<{ id: string, revision: number }>(options.endpoint, { method: 'POST', body })
      if (intent === 'publish') {
        try {
          await $fetch(`${options.endpoint}/${created.id}/publish`, {
            method: 'POST',
            body: { revision: created.revision, ...body }
          })
          toast.add({ title: 'Published', color: 'success' })
        } catch (error: any) {
          toast.add({ title: 'Draft saved, publication failed', description: error?.data?.statusMessage || error?.statusMessage, color: 'error' })
        }
      } else {
        toast.add({ title: 'Draft saved', color: 'success' })
      }
      allowNextNavigation()
      await navigateTo(`${options.destination}/${created.id}`)
    } catch (error: any) {
      toast.add({ title: 'Could not save draft', description: error?.data?.statusMessage || error?.statusMessage, color: 'error' })
    } finally {
      action.value = null
    }
  }

  return { action, isDirty, create }
}
