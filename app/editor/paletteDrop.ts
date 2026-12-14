import type { Editor } from '@tiptap/core'
import { insertComposition, palette } from './composition'

export const paletteType = 'application/x-halopress-block'

export function bindPaletteDrop(editor: Editor) {
  const root = editor.view.dom
  const line = document.createElement('div')
  line.className = 'fixed z-50 h-0.5 pointer-events-none bg-primary'
  const clear = () => line.remove()

  function handle(event: DragEvent) {
    const data = event.dataTransfer
    if (!editor.isEditable || !data?.types.includes(paletteType)) return
    event.preventDefault()
    event.stopPropagation()
    data.dropEffect = 'copy'
    const parent = (event.target as HTMLElement).closest('.halo-column') ?? root
    const children = Array.from(parent.children)
    const before = children.find((child) => {
      const rect = child.getBoundingClientRect()
      return event.clientY <= rect.top + rect.height / 2
    })
    const index = before ? children.indexOf(before) : children.length
    if (event.type === 'drop') {
      clear()
      const item = palette.find(item => item.kind === data.getData(paletteType))
      if (!item) return
      const pos = editor.view.posAtDOM(parent, index)
      insertComposition(editor, item.kind, pos).run()
      editor.view.focus()
      return
    }
    const rect = (before ?? children.at(-1) ?? parent).getBoundingClientRect()
    line.style.top = (before ? rect.top : rect.bottom) + 'px'
    line.style.left = rect.left + 'px'
    line.style.width = rect.width + 'px'
    document.body.append(line)
  }

  root.addEventListener('dragover', handle, true)
  root.addEventListener('drop', handle, true)
  root.addEventListener('dragleave', clear)
  document.addEventListener('dragend', clear)
  return () => {
    clear()
    root.removeEventListener('dragover', handle, true)
    root.removeEventListener('drop', handle, true)
    root.removeEventListener('dragleave', clear)
    document.removeEventListener('dragend', clear)
  }
}
