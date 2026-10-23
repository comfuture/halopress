import { describe, expect, it } from 'vitest'
import { createLayoutDocumentFromPreset, type LayoutAdminResource } from '../shared/site-layout'
import { menuDestinationChoices, matchesStarterLayout, availableStarterName, starterLayouts } from '../app/utils/site-setup'
import { siteMenuDocumentSchema } from '../shared/site-menu'

function resource(name = 'Classic'): LayoutAdminResource {
  return {
    id: 'existing', name, status: 'ready', revision: 3,
    document: createLayoutDocumentFromPreset('header-footer-justified', 'existing', name, id => `random-${id}`),
    createdAt: '', updatedAt: '', createdBy: null, updatedBy: null, usage: [], canDelete: true
  }
}

describe('Site setup preserves existing authoring contracts', () => {
  it('reuses starters with generated instance IDs but preserves a customized layout', () => {
    const saved = resource()
    expect(matchesStarterLayout(saved, 'header-footer-justified')).toBe(true)
    expect(matchesStarterLayout(saved, 'header-right-sidebar')).toBe(false)
    if (saved.status !== 'ready') throw new Error('Expected ready layout')
    saved.document.grid.maxWidth = 'content'
    expect(matchesStarterLayout(saved, 'header-footer-justified')).toBe(false)
    expect(saved.document.elements[0]?.id).toBe('random-site-logo')
  })

  it('does not reuse layouts that need repair and respects Unicode name uniqueness', () => {
    const broken = { ...resource(), status: 'repair-required' as const, document: null, repair: { revision: 3, issues: [] } }
    expect(matchesStarterLayout(broken, 'header-footer-justified')).toBe(false)
    expect(availableStarterName('Classic', [resource('ＣＬＡＳＳＩＣ'), resource('Classic 2')])).toBe('Classic 3')
  })

  it('all suggested layouts connect the main menu without another assignment step', () => {
    for (const starter of starterLayouts) {
      const document = createLayoutDocumentFromPreset(starter.key, 'starter', starter.label)
      expect(document.elements.some(element => element.type === 'menu' && element.props.menuSetId === 'global-navigation')).toBe(true)
    }
  })

  it('builds typed destinations from CMS identities rather than persisting display paths', () => {
    const choices = menuDestinationChoices({
      schemas: [{ schemaKey: 'news', label: 'News', fields: [] }],
      pages: [{ id: 'page-123', title: 'About us', path: '/company/about' }]
    })
    const document = siteMenuDocumentSchema.parse({ version: 1, items: choices.map((choice, index) => ({ id: `item-${index}`, label: choice.label, destination: choice.destination, children: [] })) })
    expect(document.items[1]).toMatchObject({ label: 'News', destination: { type: 'collection', schemaKey: 'news' } })
    expect(document.items[2]).toMatchObject({ label: 'About us', destination: { type: 'page', pageId: 'page-123' } })
    expect(JSON.stringify(document)).not.toContain('/company/about')
  })
})
