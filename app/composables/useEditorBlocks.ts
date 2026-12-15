export function useEditorBlocks() {
  useDocumentTheme()
  const blocksOpen = ref(false)
  const desktop = ref(false)
  const sidebar = useTemplateRef<HTMLElement>('sidebar')
  const dock = computed(() => desktop.value ? sidebar.value : null)

  onMounted(() => {
    const screen = window.matchMedia('(min-width: 1100px)')
    const sync = () => {
      desktop.value = screen.matches
      blocksOpen.value = screen.matches
    }
    sync()
    screen.addEventListener('change', sync)
    onBeforeUnmount(() => screen.removeEventListener('change', sync))
  })
  return { blocksOpen, dock }
}
