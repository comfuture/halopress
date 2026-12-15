import { contrastText, defaultSiteTheme } from '~~/shared/site-theme'

// Use the public theme artifact even for authors without theme administration rights.
// Scope the aliases to the lifetime of this editor or private preview, including popovers.
export function useDocumentTheme() {
  const { theme } = useSiteTheme()
  const colorMode = useColorMode()
  const defaults = defaultSiteTheme()
  useHead(() => {
    const active = theme.value?.siteModeEnabled ? theme.value : null
    // The site supplies both palettes. Editors and private previews use Desk's choice.
    const preference = colorMode.preference === 'system' ? colorMode.value : colorMode.preference
    const mode = preference === 'dark' ? 'dark' : 'light'
    const colors = defaults.colors[mode]
    const style: Record<string, string> = {}
    for (const [key, hex] of Object.entries(colors)) {
      style[`--halo-${key}`] = `var(--halo-color-${key}-${mode}, ${hex})`
      if (key !== 'text' && key !== 'background') {
        style[`--halo-${key}-contrast`] = `var(--halo-color-on-${key}-${mode}, ${contrastText(hex)})`
      }
    }
    style['--halo-surface'] = `var(--halo-color-surface-${mode}, var(--ui-bg-muted))`
    style['--halo-border'] = `var(--halo-color-border-${mode}, var(--ui-border))`
    return {
      link: active ? [{ rel: 'stylesheet', href: new URL(active.stylesheetUrl).pathname }] : [],
      bodyAttrs: { style }
    }
  })
  return { theme }
}
