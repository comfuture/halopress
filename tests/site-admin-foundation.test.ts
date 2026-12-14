import { describe, expect, it } from 'vitest'

import {
  buildSiteAdminNavigation,
  findSiteAdminSection,
  isSiteAdminRouteActive
} from '../shared/site-admin-sections'

describe('Site administration foundation', () => {
  it('keeps the site switch reachable while site design tools are disabled', () => {
    const disabled = buildSiteAdminNavigation('/_desk/site/general', false)
    expect(disabled.children.find(item => item.to === '/_desk/site/general')?.active).toBe(true)
    expect(disabled.children.some(item => item.to === '/_desk/site/themes')).toBe(false)
  })

  it('marks the appropriate section on nested routes and respects path boundaries', () => {
    const appearance = buildSiteAdminNavigation('/_desk/site/themes', true)
    expect(appearance.children.filter(child => child.active).map(child => child.to)).toEqual(['/_desk/site/themes'])
    const deepLayout = buildSiteAdminNavigation('/_desk/site/layouts/layout-1/edit', true)
    expect(deepLayout?.active).toBe(true)
    expect(deepLayout.children.some(child => child.active)).toBe(false)
    expect(buildSiteAdminNavigation('/_desk/site-other', true)?.active).toBe(false)
    expect(isSiteAdminRouteActive('/_desk/site/themes-extra', findSiteAdminSection('themes'))).toBe(false)
  })
})
