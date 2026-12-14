import { describe, expect, it } from 'vitest'

import { normalizeDeskColorModePreference } from '../shared/desk-preferences'
import { buildSettingsNavigation } from '../shared/settings-sections'

describe('Desk settings', () => {
  it('keeps nested settings active without matching other routes', () => {
    expect(buildSettingsNavigation('/_desk/settings/authentication').active).toBe(true)
    expect(buildSettingsNavigation('/_desk/settings-other').active).toBe(false)
    expect(buildSettingsNavigation('/_desk/site/general').active).toBe(false)
  })

  it('normalizes Desk color preferences', () => {
    expect(normalizeDeskColorModePreference('dark')).toBe('dark')
    expect(normalizeDeskColorModePreference('invalid')).toBe('system')
  })
})
