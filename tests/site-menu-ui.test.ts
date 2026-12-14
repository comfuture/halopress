import { describe, expect, it } from 'vitest'

import { siteNavigationItems } from '../app/utils/site-presentation'
import { shouldInitializeSiteMenuSelection } from '../app/utils/site-menu-editor'
import type { PublicSiteMenuDocument } from '../shared/site-menu'
import {
  defaultSitePresentation,
  toPublicSitePresentation
} from '../shared/site-presentation'

function publicPresentation(document: PublicSiteMenuDocument) {
  const presentation = toPublicSitePresentation(defaultSitePresentation(), new Set(), 'test')
  presentation.navigation = document
  return presentation
}

describe('Site menu Nuxt UI adapter', () => {
  it('emits stable safe values, metadata, canonical targets, and deterministic submenu triggers', () => {
    const presentation = publicPresentation({
      version: 1,
      items: [{
        id: 'parent-id',
        label: 'Company',
        to: '/company',
        value: 'parent-id',
        icon: 'i-lucide-info',
        badge: 2,
        children: [{
          id: 'team-id',
          value: 'team-stable',
          label: 'Team',
          to: '/company/team'
        }]
      }, {
        id: 'external-id',
        label: 'Partners',
        to: 'https://example.com',
        value: 'external-id',
        target: '_blank',
        rel: 'noopener noreferrer',
        children: []
      }]
    })

    const items = siteNavigationItems(presentation, '/company/team')
    expect(items[0]).toMatchObject({
      label: 'Company',
      value: 'parent-id',
      icon: 'i-lucide-info',
      badge: 2,
      type: 'trigger',
      active: true,
      defaultOpen: true,
      to: undefined,
      children: [{ label: 'Team', value: 'team-stable', to: '/company/team', active: true }]
    })
    expect(items[1]).toMatchObject({
      value: 'external-id',
      to: 'https://example.com',
      target: '_blank',
      rel: 'noopener noreferrer'
    })
    expect(items[0]).not.toHaveProperty('onSelect')
    expect(items[0]).not.toHaveProperty('class')
    expect(items[0]).not.toHaveProperty('ui')
  })

  it('renders the safe empty fallback without index-derived runtime state', () => {
    expect(siteNavigationItems(publicPresentation({ version: 1, items: [] }), '/')).toEqual([])
  })
})

describe('Site menu editor interaction contract', () => {
  it('initializes after a failed request is refreshed successfully without clobbering edits', () => {
    expect(shouldInitializeSiteMenuSelection(null, 'error', false)).toBe(false)
    expect(shouldInitializeSiteMenuSelection({ items: [] }, 'success', false)).toBe(true)
    expect(shouldInitializeSiteMenuSelection({ items: [] }, 'success', true)).toBe(false)
  })
})
