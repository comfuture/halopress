import type { LayoutDocument, LayoutElement, LayoutElementOfType, LayoutElementType, LayoutIntro, LayoutViewport } from './site-layout'

/**
 * Exhaustive code-owned renderer seam for #73. A renderer is selected only by
 * a validated semantic LayoutElement.type. There is deliberately no persisted
 * or API-facing component key, import path, or dynamic lookup string.
 */
export type LayoutRenderer<Element extends LayoutElement = LayoutElement, Result = unknown> = (
  element: Element
) => Result

export type LayoutRendererRegistry<Result = unknown> = {
  [Type in LayoutElementType]: LayoutRenderer<LayoutElementOfType<Type>, Result>
}

export function defineLayoutRendererRegistry<Result>(registry: LayoutRendererRegistry<Result>) {
  return Object.freeze({ ...registry }) as Readonly<LayoutRendererRegistry<Result>>
}

export function resolveLayoutRenderer<Result>(
  registry: Readonly<LayoutRendererRegistry<Result>>,
  element: LayoutElement
): LayoutRenderer<LayoutElement, Result> {
  // The discriminated element type is the only lookup input. Runtime #73 code
  // owns this exhaustive registry; documents cannot name or replace entries.
  return registry[element.type] as LayoutRenderer<LayoutElement, Result>
}

// Both public renderers use this finite mapping for standalone blocks and
// introductions. Only the asset ID, text and validated link come from Desk.
export function layoutBlockView(block: LayoutIntro) {
  const href = block.props.href
  if (block.type === 'image') {
    return {
      tag: 'figure' as const,
      image: { src: `/assets/${block.props.assetId}/raw`, alt: block.props.alt },
      href,
      linkLabel: block.props.alt.trim() ? undefined : href
    }
  }
  const headings = { 2: 'h2', 3: 'h3', 4: 'h4' } as const
  return {
    tag: block.type === 'paragraph' ? 'p' as const : headings[block.props.level],
    text: block.props.text,
    href,
    linkLabel: block.props.text.trim() ? undefined : href
  }
}

// Rows after the body use implicit auto tracks too. The body can grow to
// fit a long article or a taller sidebar without stretching unrelated rows.
export function layoutRowTracks(grid: LayoutDocument['grid'], viewport: LayoutViewport) {
  const bodyRow = grid.regions.find(region => region.id === 'content')!.placement[viewport].row
  return 'auto '.repeat(bodyRow - 1) + 'minmax(min-content, 1fr)'
}

export function layoutGridStyle(grid: LayoutDocument['grid']) {
  return {
    '--layout-mobile-rows': layoutRowTracks(grid, 'mobile'),
    '--layout-tablet-rows': layoutRowTracks(grid, 'tablet'),
    '--layout-desktop-rows': layoutRowTracks(grid, 'desktop')
  }
}

export function layoutSpacerFlex(size: LayoutElementOfType<'spacer'>['props']['size']) {
  return { flexible: '1 0 8px', small: '0 0 8px', medium: '0 0 16px', large: '0 0 32px', 'extra-large': '0 0 64px' }[size]
}
