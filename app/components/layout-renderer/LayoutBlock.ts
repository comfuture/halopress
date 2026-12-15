import { h, type FunctionalComponent } from 'vue'
import type { LayoutIntro } from '~~/shared/site-layout'
import { layoutBlockView } from '~~/shared/site-layout-renderer'

const LayoutBlock: FunctionalComponent<{ block: LayoutIntro }> = ({ block }) => {
  const { tag, image, text, href, linkLabel } = layoutBlockView(block)
  const body = image ? h('img', image) : text
  const child = href ? h('a', { href, 'aria-label': linkLabel }, body) : body
  return h(tag, { class: 'layout-block', 'data-layout-element': block.type }, child)
}

export default LayoutBlock
