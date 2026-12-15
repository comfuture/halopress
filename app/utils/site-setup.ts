import { createLayoutDocumentFromPreset, layoutNameKey, type LayoutAdminResource, type LayoutPresetKey } from '~~/shared/site-layout'
import { isSiteMenuStaticItem, type SiteMenuItem, type SiteMenuSourceOptionsResponse } from '~~/shared/site-menu'
import type { PublicNavigationDestination } from '~~/shared/site-presentation'

export const starterLayouts = [
  { key: 'header-footer-justified', label: 'Classic', description: 'A clear header, spacious content, and a simple footer.', icon: 'i-lucide-panels-top-left' },
  { key: 'header-right-sidebar', label: 'Editorial', description: 'Give stories room to breathe with an article outline alongside.', icon: 'i-lucide-panel-right' },
  { key: 'header-left-right-sidebars', label: 'Library', description: 'Keep pages and an article outline close to your content.', icon: 'i-lucide-columns-3' }
] as const satisfies ReadonlyArray<{ key: LayoutPresetKey, label: string, description: string, icon: string }>

/** Reuse only an unchanged starter. A user's customized document is never replaced. */
export function matchesStarterLayout(resource: LayoutAdminResource, key: LayoutPresetKey) {
  if (resource.status !== 'ready') return false
  const semantic = (document: typeof resource.document) => ({
    ...document,
    elements: document.elements.map(element => ({ ...element, id: '' }))
  })
  return JSON.stringify(semantic(resource.document)) === JSON.stringify(semantic(
    createLayoutDocumentFromPreset(key, resource.id, resource.name)
  ))
}

export function availableStarterName(label: string, resources: readonly LayoutAdminResource[]) {
  const names = new Set(resources.map(resource => layoutNameKey(resource.name)))
  let name = label
  for (let suffix = 2; names.has(layoutNameKey(name)); suffix++) name = `${label} ${suffix}`
  return name
}

export type MenuDestinationChoice = {
  value: string
  label: string
  icon: string
  description: string
  destination: PublicNavigationDestination
}

export function menuDestinationValue(destination: PublicNavigationDestination) {
  if (destination.type === 'home') return 'home'
  if (destination.type === 'page') return `page:${destination.pageId}`
  if (destination.type === 'collection') return `collection:${destination.schemaKey}`
  return undefined
}

export function menuDestinationChoices(options: SiteMenuSourceOptionsResponse): MenuDestinationChoice[] {
  return [
    { value: 'home', label: 'Home', icon: 'i-lucide-home', description: 'Site homepage', destination: { type: 'home' } },
    ...options.schemas.map(schema => ({
      value: `collection:${schema.schemaKey}`, label: schema.label, icon: 'i-lucide-folder', description: 'Collection',
      destination: { type: 'collection' as const, schemaKey: schema.schemaKey }
    })),
    ...options.pages.map(page => ({
      value: `page:${page.id}`, label: page.title, icon: 'i-lucide-file-text', description: page.path,
      destination: { type: 'page' as const, pageId: page.id }
    }))
  ]
}

export function menuItemDestinationLabel(item: SiteMenuItem, options: SiteMenuSourceOptionsResponse | null | undefined) {
  if (!isSiteMenuStaticItem(item)) return 'Automatic links · edit in advanced menus'
  const destination = item.destination
  switch (destination.type) {
    case 'home': return 'Homepage'
    case 'collection': return `Collection · ${options?.schemas.find(schema => schema.schemaKey === destination.schemaKey)?.label ?? destination.schemaKey}`
    case 'page': return `Page · ${options?.pages.find(page => page.id === destination.pageId)?.title ?? destination.pageId}`
    case 'external': return destination.url
    case 'content': return 'Content item'
  }
}
