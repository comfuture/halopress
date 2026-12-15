import { readBody, type H3Event } from 'h3'
import { z } from 'zod'
import { templateSelectionSchema } from '../../../shared/site-template'
import { siteTemplates } from '../../../shared/site-templates'
import { getDb } from '../../db/db'
import { requireAdmin } from '../../utils/auth'
import { applyPreviewDeliveryHeaders } from '../../utils/delivery-policy'
import { badRequest, notFound } from '../../utils/http'
import { requireSiteLayoutsEnabled } from '../../utils/site-layout-http'

export async function templateAdmin(event: H3Event) {
  applyPreviewDeliveryHeaders(event)
  const session = await requireAdmin(event)
  await requireSiteLayoutsEnabled(event)
  return { db: await getDb(event), actorId: (session.user as { id?: string })?.id ?? null }
}

export const activationTokenSchema = z.object({ token: z.string().regex(/^[0-9a-f]{64}$/) }).strict()

export async function readSelection(event: H3Event, activate = false) {
  const body = await readBody(event)
  const parsed = templateSelectionSchema.extend({
    token: activationTokenSchema.shape.token.optional()
  }).safeParse(body)
  if (!parsed.success || (activate && !parsed.data.token)) throw badRequest('Invalid Site Template selection')
  const template = siteTemplates.find(candidate => candidate.id === parsed.data.id)
  if (!template) throw notFound('Unknown Site Template')
  return { template, selection: { ...parsed.data, token: parsed.data.token ?? '' } }
}
