import { getQuery } from 'h3'
import { z } from 'zod'
import { createLayoutDocumentFromPreset, layoutIdSchema, layoutPresetKeys } from '../../../shared/site-layout'
import { requireAdmin } from '../../utils/auth'
import { applyPrivateDeliveryHeaders } from '../../utils/delivery-policy'
import { resolveLayoutRendering } from '../../utils/layout-rendering'
import { resolveSiteLayout } from '../../utils/layout-assignments'
import { resolveLayoutProjection } from '../../utils/site-layouts'
import { requireSiteLayoutsEnabled } from '../../utils/site-layout-http'
import { badRequest } from '../../utils/http'

export default defineEventHandler(async (event) => {
  applyPrivateDeliveryHeaders(event)
  await requireAdmin(event)
  await requireSiteLayoutsEnabled(event)
  const query = getQuery(event)
  const input = z.string().max(256).optional().safeParse(query.selection)
  if (!input.success) throw badRequest('Choose a supported layout')
  const selection = input.data ?? ''
  return await resolveLayoutRendering({
    event,
    context: { visibility: 'preview', documentKind: 'site', documentId: 'home', schemaKey: null, schemaVersion: null, canonicalPath: '/' },
    resolveAssignment: async () => {
      if (selection.startsWith('preset:')) {
        const preset = z.enum(layoutPresetKeys).safeParse(selection.slice(7))
        if (!preset.success) throw badRequest('Choose a supported layout')
        const document = createLayoutDocumentFromPreset(preset.data, 'starter-preview', 'Layout preview')
        return { status: 'ready', source: 'site', layoutId: document.layoutId, name: document.name, revision: 1, document }
      }
      if (selection.startsWith('saved:')) {
        const id = layoutIdSchema.safeParse(selection.slice(6))
        if (!id.success) throw badRequest('Choose an available layout')
        const resource = await resolveLayoutProjection(event, id.data)
        if (resource.status !== 'ready') throw badRequest('Choose an available layout')
        return { ...resource, source: 'site' }
      }
      if (selection === 'built-in') return { status: 'fallback', source: 'built-in', reason: 'unassigned' }
      if (selection) throw badRequest('Choose a supported layout')
      return await resolveSiteLayout(event)
    }
  })
})
