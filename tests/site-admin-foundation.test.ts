import { describe, expect, it } from 'vitest'

import {
  SITE_ADMIN_CHILD_SECTIONS,
  SITE_ADMIN_SECTIONS,
  buildSiteAdminNavigation,
  findSiteAdminSection,
  isSiteAdminRouteActive
} from '../shared/site-admin-sections'

describe('Site administration foundation', () => {
  it('owns one overview plus General, Themes, Layouts, and Menus child routes', () => {
    expect(SITE_ADMIN_SECTIONS.map(section => section.id)).toEqual([
      'overview',
      'general',
      'themes',
      'layouts',
      'menus'
    ])
    expect(SITE_ADMIN_SECTIONS.map(section => section.to)).toEqual([
      '/_desk/site',
      '/_desk/site/general',
      '/_desk/site/themes',
      '/_desk/site/layouts',
      '/_desk/site/menus'
    ])
    expect(SITE_ADMIN_CHILD_SECTIONS.map(section => section.label)).toEqual(['Appearance', 'Settings'])
    expect(new Set(SITE_ADMIN_SECTIONS.map(section => section.to)).size).toBe(SITE_ADMIN_SECTIONS.length)
  })

  it('keeps General reachable when disabled and marks exact or deep routes when enabled', () => {
    expect(buildSiteAdminNavigation('/_desk/site/general', false)).toMatchObject({
      active: true,
      children: [{ label: 'Settings', to: '/_desk/site/general', active: true }]
    })

    const overview = buildSiteAdminNavigation('/_desk/site', true)
    expect(overview).toMatchObject({
      label: 'Site',
      to: '/_desk/site',
      value: 'site',
      active: true,
      children: [
        { label: 'Appearance', to: '/_desk/site/themes', active: false },
        { label: 'Settings', to: '/_desk/site/general', active: false }
      ]
    })

    const deepLayout = buildSiteAdminNavigation('/_desk/site/layouts/layout-1/edit', true)
    expect(deepLayout?.active).toBe(true)
    expect(deepLayout?.children.map(child => child.active)).toEqual([false, false])
    expect(buildSiteAdminNavigation('/_desk/site-other', true)?.active).toBe(false)
    expect(isSiteAdminRouteActive('/_desk/site/themes-extra', findSiteAdminSection('themes'))).toBe(false)
  })
})
