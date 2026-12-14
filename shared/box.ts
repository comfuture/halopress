import { isSafePageUrl } from './page-blocks'
import { contrastText } from './site-theme'

export const boxColors = {
  primary: 'Primary',
  secondary: 'Secondary',
  success: 'Success',
  warning: 'Warning',
  error: 'Error',
  background: 'Background',
  surface: 'Surface',
  neutral: 'Neutral',
  text: 'Text',
  info: 'Info'
} as const
export type BoxColor = keyof typeof boxColors

export function isBoxColor(value: unknown): value is BoxColor {
  return typeof value === 'string' && Object.hasOwn(boxColors, value)
}

function boxColorCss(value: string) {
  return isBoxColor(value) ? `var(--halo-${value})` : value
}

export function readBoxColor(value: string) {
  const token = /^var\(--halo-([a-z]+)\)$/.exec(value.trim())?.[1]
  return isBoxColor(token) ? token : value.trim()
}

export function cardLink(value: unknown, content: unknown) {
  if (typeof value !== 'string' || !value || value.length > 2048 || !isSafePageUrl(value)) return
  const children = Array.isArray(content) ? content : []
  const title = children.find(child => child?.type === 'heading') ?? children.find(child => child?.type === 'paragraph')
  let label = ''
  if (Array.isArray(title?.content)) {
    for (const part of title.content) {
      if (typeof part?.text === 'string') label += part.text.slice(0, 160 - label.length)
      if (label.length >= 160) break
    }
  }
  return { href: value, label: label.trim() || value }
}

export type BoxKind = 'segment' | 'card'

export const boxDefaults = {
  segment: { radius: 8, padding: 16, borderWidth: 1, borderColor: 'auto', background: 'auto', foreground: 'auto', shadow: false },
  card: { radius: 16, padding: 24, borderWidth: 1, borderColor: 'auto', background: 'auto', foreground: 'auto', shadow: true }
}

export const imageRatios = { square: '1 / 1', landscape: '16 / 9', original: 'auto' } as const
export type BoxAppearance = typeof boxDefaults.segment & { imageRatio?: keyof typeof imageRatios }
export const boxLimits = { radius: 64, padding: 96, borderWidth: 8 }

export function isBox(type: string): type is BoxKind {
  return type === 'segment' || type === 'card'
}

function color(value: unknown) {
  if (isBoxColor(value)) return value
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
    foreground: color(attrs?.foreground),
    background: attrs?.background === 'transparent' ? 'transparent' : color(attrs?.background),
    shadow: typeof attrs?.shadow === 'boolean' ? attrs.shadow : defaults.shadow,
    ...(kind === 'card' && (attrs?.imageRatio === 'landscape' || attrs?.imageRatio === 'original')
      ? { imageRatio: attrs.imageRatio }
      : {})
  }
}

export function automaticInk(background: string) {
  if (/^#[a-f\d]{6}$/i.test(background)) return contrastText(background)
  if (background === 'text') return 'background'
  if (background === 'background' || background === 'surface') return 'text'
  if (isBoxColor(background)) return `${background}-contrast`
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
  if (box.borderColor !== 'auto') style.push(`--box-border:${boxColorCss(box.borderColor)}`)
  if (box.background !== 'auto') style.push(`--box-fill:${boxColorCss(box.background)}`)
  if (box.foreground !== 'auto') {
    style.push(`--box-ink:${boxColorCss(box.foreground)}`, 'color:var(--box-ink)')
  } else {
    const ink = automaticInk(box.background)
    if (ink) style.push(ink.startsWith('#') ? `color:${ink}` : `color:var(--halo-${ink})`)
  }
  if (box.shadow) style.push('box-shadow:0 3px 12px rgb(0 0 0 / 10%)')
  return style.join(';')
}
