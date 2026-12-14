import { z } from 'zod'

export const collectionDesign = z.object({
  template: z.enum(['list', 'cards', 'catalog-grid', 'blog']).optional(),
  heading: z.string().trim().max(120).optional(),
  image: z.boolean().optional(),
  summary: z.boolean().optional(),
  date: z.boolean().optional(),
  order: z.enum(['desc', 'asc']).optional(),
  pageSize: z.number().int().min(1).max(50).optional()
}).strict()
export const collectionDesigns = z.object({
  defaults: collectionDesign,
  overrides: z.array(z.object({
    fieldId: z.string().min(1).max(128),
    value: z.string().min(1).max(256),
    design: collectionDesign
  }).strict()).max(100)
}).strict()

export type CollectionDesign = z.infer<typeof collectionDesign>
export type CollectionDesigns = z.infer<typeof collectionDesigns>

export function resolveCollectionDesign(designs?: CollectionDesigns, fieldId?: string, value?: string) {
  const override = designs?.overrides.find(item => item.fieldId === fieldId && item.value === value)
  return { ...designs?.defaults, ...override?.design }
}

export type CollectionRow = {
  id: string
  title: string | null
  description: string | null
  to: string
  image: string | null
  updatedAt: number
}

export type CollectionFeed = {
  items: CollectionRow[]
  selections: Record<string, string[]>
  extras: Record<string, string>
  facets: Array<{
    key: string
    label: string
    options: Array<{ label: string, value: string }>
    multiple: boolean
  }>
  title: string
  heading: string
  description?: string
  design: CollectionDesign
  nextCursor: string | null
  previousCursor: string | null
}
