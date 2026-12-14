export type BoxKind = 'segment' | 'card'

export const boxDefaults = {
  segment: { radius: 8, padding: 16, borderWidth: 1, borderColor: 'auto', background: 'auto', shadow: false },
  card: { radius: 16, padding: 24, borderWidth: 1, borderColor: 'auto', background: 'auto', shadow: true }
}

export const imageRatios = { square: '1 / 1', landscape: '16 / 9', original: 'auto' } as const
export type BoxAppearance = typeof boxDefaults.segment & { imageRatio?: keyof typeof imageRatios }
export const boxLimits = { radius: 64, padding: 96, borderWidth: 8 }

export function isBox(type: string): type is BoxKind {
  return type === 'segment' || type === 'card'
}

function color(value: unknown) {
  return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value : 'auto'
}

export function boxAppearance(kind: BoxKind, attrs: Partial<BoxAppearance> = {}): BoxAppearance {
  const defaults = boxDefaults[kind]
  function pixels(key: keyof typeof boxLimits) {
    const value = attrs?.[key]
    return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= boxLimits[key]
      ? value
      : defaults[key]
  }
  return {
    radius: pixels('radius'),
    padding: pixels('padding'),
    borderWidth: pixels('borderWidth'),
    borderColor: color(attrs?.borderColor),
    background: attrs?.background === 'transparent' ? 'transparent' : color(attrs?.background),
    shadow: typeof attrs?.shadow === 'boolean' ? attrs.shadow : defaults.shadow,
    ...(kind === 'card' && (attrs?.imageRatio === 'landscape' || attrs?.imageRatio === 'original')
      ? { imageRatio: attrs.imageRatio }
      : {})
  }
}

// Only validated lengths, RGB colors and code-owned keywords reach CSS.
export function boxStyle(kind: BoxKind, attrs: Partial<BoxAppearance>) {
  const box = boxAppearance(kind, attrs)
  const style = [
    `border-radius:${box.radius}px`,
    kind === 'card' ? `--card-padding:${box.padding}px` : `padding:${box.padding}px`,
    `border-width:${box.borderWidth}px`
  ]
  if (kind === 'card') style.push(`--card-ratio:${imageRatios[box.imageRatio ?? 'square']}`)
  if (box.borderColor !== 'auto') style.push(`--box-border:${box.borderColor}`)
  if (box.background !== 'auto') style.push(`--box-fill:${box.background}`)
  if (box.background.startsWith('#')) {
    const rgb = Number.parseInt(box.background.slice(1), 16)
    const lightness = (rgb >> 16) * 299 + (rgb >> 8 & 255) * 587 + (rgb & 255) * 114
    style.push(`color:${lightness > 135000 ? '#18181b' : '#ffffff'}`)
  }
  if (box.shadow) style.push('box-shadow:0 3px 12px rgb(0 0 0 / 10%)')
  return style.join(';')
}
