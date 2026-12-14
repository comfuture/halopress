export function resolveDisplayLocale(value?: string) {
  for (const entry of value?.split(',') ?? []) {
    const tag = entry.split(';', 1)[0]?.trim()
    if (!tag || tag === '*') continue
    try {
      const [locale] = Intl.DateTimeFormat.supportedLocalesOf(tag)
      if (locale) return locale
    } catch {
      // Ignore malformed language ranges and try the next preference.
    }
  }
  return 'en-US'
}

export function useDisplayLocale() {
  return useState<string>('display-locale', () => {
    if (import.meta.server) {
      const headers = useRequestHeaders(['accept-language'])
      return resolveDisplayLocale(headers['accept-language'])
    }

    if (typeof navigator !== 'undefined' && navigator.language) {
      return navigator.language
    }

    return 'en-US'
  })
}

export function formatDate(
  value: string | number | Date,
  locale: string,
  options?: Intl.DateTimeFormatOptions
) {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    ...options
  }).format(date)
}

export function formatDateTime(value: string | number | Date, locale: string, options?: Intl.DateTimeFormatOptions) {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    ...options
  }).format(date)
}

// Worker dates are UTC. Use the same zone on the first client render.
export function useDisplayTimeZone() {
  const zone = ref('UTC')
  onMounted(() => {
    zone.value = Intl.DateTimeFormat().resolvedOptions().timeZone
  })
  return zone
}

export function formatInvitationExpiry(value: string, locale: string) {
  return formatDate(value, locale, { month: 'short', timeZone: 'UTC' })
}
