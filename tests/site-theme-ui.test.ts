import { describe, expect, it } from 'vitest'

import { haloThemeAdapterStyle, siteThemeStyle } from '../app/utils/site-presentation'
import { createPortablePageRendering, PORTABLE_CONTENT_STYLESHEET_PATH } from '../shared/portable-content'
import { defaultSitePresentation, toPublicSitePresentation } from '../shared/site-presentation'
import { defaultSiteTheme } from '../shared/site-theme'
import { buildSiteThemeArtifact } from '../server/utils/site-theme-settings'

describe('Site Theme app and mode boundaries', () => {
  it('retains legacy Nuxt UI shell tokens while disabled and maps every v4 semantic role while enabled', () => {
    const presentation = toPublicSitePresentation(defaultSitePresentation(), new Set(), 'test')
    const disabled = siteThemeStyle(presentation, false)
    expect(disabled['--ui-color-primary-500']).toBe('var(--color-purple-500)')
    expect(disabled['--ui-color-neutral-500']).toBe('var(--color-zinc-500)')
    expect(disabled['--ui-radius']).toBe('0.25rem')
    expect(disabled['--site-line-height']).toBe('1.6')
    expect(disabled['--ui-primary']).toBeUndefined()

    const enabled = siteThemeStyle(presentation, true)
    expect(enabled).toEqual(haloThemeAdapterStyle())
    const exactRoles = {
      '--ui-text': '--halo-site-color-text',
      '--ui-text-dimmed': '--halo-site-color-text-dimmed',
      '--ui-text-muted': '--halo-site-color-text-muted',
      '--ui-text-toned': '--halo-site-color-text-toned',
      '--ui-text-highlighted': '--halo-site-color-text-highlighted',
      '--ui-text-inverted': '--halo-site-color-text-inverted',
      '--ui-bg': '--halo-site-color-background',
      '--ui-bg-muted': '--halo-site-color-background-muted',
      '--ui-bg-elevated': '--halo-site-color-background-elevated',
      '--ui-bg-accented': '--halo-site-color-background-accented',
      '--ui-bg-inverted': '--halo-site-color-background-inverted',
      '--ui-border': '--halo-site-color-border',
      '--ui-border-muted': '--halo-site-color-border-muted',
      '--ui-border-accented': '--halo-site-color-border-accented',
      '--ui-border-inverted': '--halo-site-color-border-inverted'
    } as const
    for (const [variable, haloRole] of Object.entries(exactRoles)) {
      expect(enabled[variable]).toContain(`var(${haloRole}`)
    }
    for (const variable of [
      '--ui-primary', '--ui-secondary', '--ui-success', '--ui-info', '--ui-warning', '--ui-error', '--ui-radius'
    ]) expect(enabled[variable]).toContain('var(--halo-')
    expect(enabled['--ui-color-primary-500']).toBeUndefined()
  })

  it('keeps the Theme artifact in headless envelopes when Site mode is disabled', () => {
    const artifact = buildSiteThemeArtifact(defaultSiteTheme())
    const theme = {
      revision: artifact.revision,
      stylesheetRevision: artifact.stylesheetRevision,
      stylesheetUrl: `https://press.example.com${artifact.stylesheetPath}`,
      colorMode: artifact.value.colorMode,
      siteModeEnabled: false
    }
    const rendering = createPortablePageRendering({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Portable Theme' }] }]
    }, { origin: 'https://press.example.com', theme })
    expect(rendering.stylesheets).toEqual([
      `https://press.example.com${PORTABLE_CONTENT_STYLESHEET_PATH}`,
      theme.stylesheetUrl
    ])
    expect(rendering.themeRevision).toBe(artifact.revision)
  })
})
