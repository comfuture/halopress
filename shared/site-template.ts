import { z } from 'zod'
import { layoutDocumentSchema } from './site-layout'
import { siteMenuDocumentSchema } from './site-menu'
import { siteThemeSchema } from './site-theme'

const key = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,79}$/)
const text = z.string().trim().min(1).max(160)
const path = z.string().min(2).max(512)
const document = z.record(z.string(), z.json())
const assetPath = z.string().regex(/^\/templates\/[\w-]+\.webp$/)
export const templateSchemaKey = z.string().regex(/^[a-z0-9][a-z0-9_]{0,79}$/)
export const templateSelectionSchema = z.object({
  id: key,
  schemaKey: templateSchemaKey.optional(),
  pagePaths: z.record(key, path).optional(),
  includeSamples: z.boolean().default(false)
}).strict()

const design = z.enum(['showcase', 'journal', 'newspaper'])
const field = z.object({
  key: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,79}$/),
  title: text,
  kind: z.enum(['string', 'text', 'richtext', 'asset', 'enum', 'date']),
  enumValues: z.array(z.object({ label: text, value: text }).strict()).min(1).max(100).optional()
}).strict().refine(value => (value.kind === 'enum') === !!value.enumValues, 'Only enum fields require options')

// This contract travels with the package. Keys in nested documents are package
// references. Only a validated, locally rebound document reaches persistence.
export const siteTemplateSchema = z.object({
  contractVersion: z.literal(1),
  id: key,
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  publisher: text,
  name: text.max(64),
  design,
  description: z.string().trim().min(1).max(500),
  capabilities: z.array(z.enum(['layout', 'theme', 'menu', 'pages', 'collections', 'contentList', 'assets', 'samples'])).max(8),
  preview: assetPath.optional(),
  assets: z.array(z.object({
    key, path: assetPath, sha256: z.string().regex(/^[0-9a-f]{64}$/), license: text
  }).strict()).max(0),
  theme: siteThemeSchema,
  layout: layoutDocumentSchema,
  menu: siteMenuDocumentSchema,
  schema: z.object({
    key: templateSchemaKey, title: text, fields: z.array(field).min(1).max(40)
  }).strict(),
  pages: z.array(z.object({ key, title: text, path, content: document }).strict()).min(1).max(12),
  home: key,
  samples: z.array(z.object({ title: text, content: document }).strict()).max(30)
}).strict()

type Manifest = z.output<typeof siteTemplateSchema>
export type SiteTemplate = Omit<Manifest, 'pages' | 'samples'> & {
  pages: { key: string, title: string, path: string, content: Record<string, unknown> }[]
  samples: { title: string, content: Record<string, unknown> }[]
}
export type TemplateSelection = z.input<typeof templateSelectionSchema>
export type TemplatePlan = {
  id: string
  digest: string
  token: string
  schemaKey: string
  pages: { key: string, path: string, title: string }[]
  changes: string[]
  conflicts: string[]
  includeSamples: boolean
}
const resourceId = z.string().min(1).max(128)
const identifiers = z.record(key, resourceId)
const hash = z.string().regex(/^[0-9a-f]{64}$/)
export const templateInstallationSchema = z.object({
  id: key, version: text, design, digest: hash, token: hash,
  schemaKey: templateSchemaKey, homeId: resourceId, menuId: resourceId, layoutId: resourceId,
  pageIds: identifiers, fieldIds: identifiers, assetIds: identifiers, sampleIds: z.array(resourceId)
}).strict()
export type TemplateInstallation = z.output<typeof templateInstallationSchema>
export type TemplateStatus = { active: TemplateInstallation | null, canRollback: boolean }
