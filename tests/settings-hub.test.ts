import { describe, expect, it } from 'vitest'

import { normalizeDeskColorModePreference } from '../shared/desk-preferences'
import {
  SETTINGS_SECTIONS,
  buildSettingsNavigation,
  findSettingsSection,
  isSettingsRouteActive
} from '../shared/settings-sections'

describe('Settings navigation and ownership', () => {
  it('registers only actionable Desk-owned destinations and marks deep routes', () => {
    expect(SETTINGS_SECTIONS.map(section => section.id)).toEqual(['preferences', 'access', 'operations'])
    expect(SETTINGS_SECTIONS.map(section => section.to)).toEqual([
      '/_desk/settings/preferences',
      '/_desk/settings/access',
      '/_desk/settings/operations'
    ])
    expect(new Set(SETTINGS_SECTIONS.map(section => section.to)).size).toBe(SETTINGS_SECTIONS.length)
    expect(SETTINGS_SECTIONS.map(section => section.label).join(' ')).not.toMatch(
      /Overview|Site|Appearance|Navigation|Footer|Publishing|Integrations/
    )

    const access = findSettingsSection('access')
    expect(isSettingsRouteActive('/_desk/settings/access/security', access)).toBe(true)
    expect(isSettingsRouteActive('/_desk/settings/accessibility', access)).toBe(false)
    expect(buildSettingsNavigation('/_desk/settings/access')).toMatchObject({
      label: 'Settings',
      to: '/_desk/settings/preferences',
      value: 'settings',
      active: true,
      children: [
        { label: 'Desk preferences', active: false },
        { label: 'Authentication & membership', active: true },
        { label: 'Operations', active: false }
      ]
    })
  })

  it('normalizes Desk color preferences', () => {
    expect(normalizeDeskColorModePreference('dark')).toBe('dark')
    expect(normalizeDeskColorModePreference('invalid')).toBe('system')
  })
})
