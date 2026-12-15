export const PUBLIC_PAGE_ROUTE_PREFIX = 'p'

export const RESERVED_PUBLIC_PATH_SEGMENTS = new Set([
  '_desk',
  '_install',
  '_ipx',
  '_nuxt',
  '_preview',
  'account',
  'apple-touch-icon.png',
  'api',
  'assets',
  'auth',
  'branding',
  'cdn-cgi',
  'favicon.ico',
  'favicon.png',
  'login',
  PUBLIC_PAGE_ROUTE_PREFIX,
  'robots.txt',
  'search',
  'signup',
  'sitemap.xml'
])

export const RESERVED_SCHEMA_KEYS = RESERVED_PUBLIC_PATH_SEGMENTS

export function isReservedSchemaKey(key: string) {
  return RESERVED_SCHEMA_KEYS.has(key.normalize('NFKC').toLocaleLowerCase('en-US'))
}

export class PublicPathValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PublicPathValidationError'
  }
}

export function normalizePublicSlug(value: unknown) {
  if (typeof value !== 'string' && typeof value !== 'number') return ''
  const normalized = String(value)
    .normalize('NFKC')
    .trim()
    .toLocaleLowerCase('en-US')
    .replace(/[\p{Z}\s_]+/gu, '-')
    .replace(/[^\p{L}\p{M}\p{N}-]+/gu, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '')
  return [...normalized].slice(0, 120).join('')
}

export function publicPathFromDecodedSegments(values: unknown[], preserveCase = false) {
  if (!values.length) throw new PublicPathValidationError('Public path must contain at least one segment')
  const segments = values.map((value) => {
    if (typeof value !== 'string') {
      throw new PublicPathValidationError('Public path contains an invalid encoded segment')
    }
    const normalized = value.normalize('NFKC')
    if (!normalized || normalized.includes('/') || normalized.includes('\\')) {
      throw new PublicPathValidationError('Public path contains an invalid encoded segment')
    }
    return normalized
  })
  return publicPathLookupKey(`/${segments.join('/')}`, { allowReserved: true, preserveCase })
}

export function publicPathLookupKey(value: unknown, options: { allowReserved?: boolean, preserveCase?: boolean } = {}) {
  if (typeof value !== 'string') throw new PublicPathValidationError('Public path must be text')
  const input = value.normalize('NFKC').trim()
  if (input.includes('\\')) throw new PublicPathValidationError('Public path cannot contain backslashes')
  const hasControlCharacter = [...input].some((character) => {
    const codePoint = character.codePointAt(0) ?? 0
    return codePoint <= 31 || codePoint === 127
  })
  if (/[?#%]/u.test(input) || hasControlCharacter) {
    throw new PublicPathValidationError('Public path cannot contain query, fragment, percent, or control characters')
  }
  const rawSegments = input.split('/').filter(Boolean)
  if (!rawSegments.length) throw new PublicPathValidationError('Public path must contain at least one segment')
  if (rawSegments.length > 8) throw new PublicPathValidationError('Public path can contain at most 8 segments')
  const normalizedFirst = rawSegments[0]!.normalize('NFKC').trim().toLocaleLowerCase('en-US')
  if (!options.allowReserved && RESERVED_PUBLIC_PATH_SEGMENTS.has(normalizedFirst)) {
    throw new PublicPathValidationError(`Public path uses reserved segment: ${normalizedFirst}`)
  }
  const segments = rawSegments.map((segment) => {
    const trimmed = segment.normalize('NFKC').trim()
    const normalized = options.preserveCase ? trimmed : trimmed.toLocaleLowerCase('en-US')
    if (!normalized || normalized === '.' || normalized === '..' || /[\p{Z}\s/]/u.test(normalized)) {
      throw new PublicPathValidationError('Public path contains an empty or invalid segment')
    }
    return normalized
  })
  if (!options.allowReserved && RESERVED_PUBLIC_PATH_SEGMENTS.has(segments[0]!)) {
    throw new PublicPathValidationError(`Public path uses reserved segment: ${segments[0]}`)
  }
  const path = `/${segments.join('/')}`
  if (path.length > 512) throw new PublicPathValidationError('Public path is too long')
  return path
}

export function normalizePublicPath(value: unknown, options: { allowReserved?: boolean } = {}) {
  if (typeof value !== 'string') throw new PublicPathValidationError('Public path must be text')
  const input = value.normalize('NFKC').trim()
  if (input.includes('\\')) throw new PublicPathValidationError('Public path cannot contain backslashes')
  const rawSegments = input.split('/').filter(Boolean)
  const normalizedFirst = rawSegments[0]?.normalize('NFKC').trim().toLocaleLowerCase('en-US')
  if (!options.allowReserved && normalizedFirst && RESERVED_PUBLIC_PATH_SEGMENTS.has(normalizedFirst)) {
    throw new PublicPathValidationError(`Public path uses reserved segment: ${normalizedFirst}`)
  }
  const segments = rawSegments.map((segment) => {
    const normalized = normalizePublicSlug(segment)
    if (!normalized) throw new PublicPathValidationError('Public path contains an empty or invalid segment')
    return normalized
  })
  return publicPathLookupKey(`/${segments.join('/')}`, options)
}

export const routeVariableName = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/

export function normalizePagePath(value: string) {
  const input = value.normalize('NFKC').trim()
  if (!/[[\]]/.test(input)) return normalizePublicPath(input)
  if (/[\\?#%]/.test(input)) throw new PublicPathValidationError('Enter a path without a query or fragment')
  const names = new Set<string>()
  const parts = input.split('/').filter(Boolean).map((part, i) => {
    if (!/[[\]]/.test(part)) {
      if (!i && isReservedSchemaKey(part.trim())) throw new PublicPathValidationError('Reserved path')
      const slug = normalizePublicSlug(part)
      if (!slug) throw new PublicPathValidationError('Invalid path segment')
      return slug
    }
    const name = part.slice(1, -1)
    if (!i || !part.startsWith('[') || !part.endsWith(']') || !routeVariableName.test(name) || names.has(name)) {
      throw new PublicPathValidationError('Use unique [name] segments after a fixed prefix')
    }
    names.add(name)
    return part
  })
  return publicPathLookupKey('/' + parts.join('/'), { preserveCase: true })
}

// The registry stores concrete claims for collections and entries. Page
// patterns use the same segment grammar but bind their values at read time.
export function publicRoutePattern(pattern: string) {
  const segments = pattern.split('/').slice(1)
  const keys = segments.map(part => part.startsWith('[') ? part.slice(1, -1) : '')
  return {
    names: keys.filter(Boolean),
    build(params: Record<string, string>) {
      return publicPathFromDecodedSegments(segments.map((part, i) => keys[i] ? params[keys[i]!] : part), true)
    },
    match(path: string) {
      const input = path.split('/').slice(1)
      if (input.length !== segments.length) return null
      const params: Record<string, string> = Object.create(null)
      for (const [i, part] of input.entries()) {
        const key = keys[i]
        if (key) params[key] = part
        else if (part.toLocaleLowerCase('en-US') !== segments[i]) return null
      }
      return params
    },
    overlaps(other: string) {
      const parts = other.split('/').slice(1)
      return segments.length === parts.length && segments.every((part, i) =>
        keys[i] || parts[i]!.startsWith('[') || parts[i] === part)
    }
  }
}

const collectionRoute = publicRoutePattern('/[schema]')
const entryRoute = publicRoutePattern('/[schema]/[slug]')

export function collectionPath(schemaKey: string) {
  return collectionRoute.build({ schema: schemaKey.normalize('NFKC').toLocaleLowerCase('en-US') })
}

export function publicPathToHref(path: string) {
  if (path === '/') return path
  return `/${path.split('/').filter(Boolean).map(segment => encodeURIComponent(segment)).join('/')}`
}

export function publicParentPath(path: string | null) {
  if (!path || path === '/') return '/'
  const normalized = path.replace(/\/+$/, '')
  const separator = normalized.lastIndexOf('/')
  return separator <= 0 ? '/' : normalized.slice(0, separator)
}

export function legacyContentPath(schemaKey: string, contentId: string) {
  return publicPathLookupKey(`/${schemaKey.normalize('NFKC').toLocaleLowerCase('en-US')}/${String(contentId).normalize('NFKC').toLocaleLowerCase('en-US')}`, { allowReserved: true })
}

export function legacyPagePath(pageId: string) {
  return publicPathLookupKey(`/${PUBLIC_PAGE_ROUTE_PREFIX}/${String(pageId).normalize('NFKC').toLocaleLowerCase('en-US')}`, { allowReserved: true })
}

export function generatedContentPath(schemaKey: string, value: unknown, contentId: string) {
  const slug = normalizePublicSlug(value) || normalizePublicSlug(contentId)
  return entryRoute.build({ schema: schemaKey.normalize('NFKC').toLocaleLowerCase('en-US'), slug })
}

export function generatedPagePath(requestedPath: unknown, title: unknown, pageId: string) {
  if (typeof requestedPath === 'string' && requestedPath.trim()) return normalizePagePath(requestedPath)
  const slug = normalizePublicSlug(title)
  if (slug && !RESERVED_PUBLIC_PATH_SEGMENTS.has(slug)) return normalizePublicPath(`/${slug}`)
  return legacyPagePath(pageId)
}

export { resolvePublicNavigationTarget } from './site-presentation'
