import { describe, expect, it } from 'vitest'

import { buildDeskNavigationGroups } from '../app/utils/desk-navigation'
import { buildSettingsNavigation } from '../shared/settings-sections'
import { buildSiteAdminNavigation } from '../shared/site-admin-sections'

function navigation(siteModeEnabled: boolean, path = '/_desk') {
  return buildDeskNavigationGroups({
    contentChildren: [{ label: 'Articles', to: '/_desk/content/article' }],
    siteNavigation: buildSiteAdminNavigation(path, siteModeEnabled),
    settingsNavigation: buildSettingsNavigation(path),
    siteModeEnabled,
    active: {
      schemas: path.startsWith('/_desk/schemas'),
      users: path.startsWith('/_desk/users'),
      content: path.startsWith('/_desk/content'),
      pages: path.startsWith('/_desk/pages'),
      assets: path.startsWith('/_desk/assets')
    }
  })
}

describe('Desk navigation', () => {
  it('only offers a public site exit when enabled', () => {
    const exits = (enabled: boolean) => navigation(enabled).flat().filter(item => item.to === '/')
    expect(exits(false)).toHaveLength(0)
    expect(exits(true)).toHaveLength(1)
  })

  it('preserves nested active state', () => {
    const siteGroups = navigation(true, '/_desk/site/layouts/layout-1/edit')
    const settingsGroups = navigation(true, '/_desk/settings/access')
    const contentGroups = navigation(true, '/_desk/content/article/entry-1')

    expect(siteGroups[0]?.[4]).toMatchObject({ label: 'Site', active: true })
    expect(siteGroups[0]?.[4]?.children?.map(item => item.label)).toEqual(['Appearance', 'Settings'])
    expect(settingsGroups[1]?.[2]).toMatchObject({ label: 'Settings', active: true })
    expect(settingsGroups[1]?.[2]?.children?.find(item => item.label === 'Authentication & membership'))
      .toMatchObject({ active: true })
    expect(contentGroups[0]?.[1]).toMatchObject({
      label: 'Content',
      value: 'content',
      defaultOpen: true,
      active: true,
      children: [{ label: 'Articles', to: '/_desk/content/article' }]
    })
  })
})
