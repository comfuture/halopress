import { pageVariables } from '../../../shared/page-variables'
import { getQuery, readBody } from 'h3'
import { contentListSchema } from '../../../shared/content-list'
import { getDb } from '../../db/db'
import { previewList } from '../../site/content-lists'
import { requireAdmin } from '../../utils/auth'
import { applyPreviewDeliveryHeaders } from '../../utils/delivery-policy'
import { badRequest } from '../../utils/http'
import { requireTrustedRequestOrigin } from '../../utils/request-origin'

export default defineEventHandler(async (event) => {
  applyPreviewDeliveryHeaders(event)
  await requireAdmin(event)
  const result = contentListSchema.safeParse(await readBody(event))
  if (!result.success) throw badRequest('Check the source and offset settings')
  const { sample, search } = getQuery(event)
  const variables = pageVariables(
    Object.fromEntries(new URLSearchParams(typeof sample === 'string' ? sample : '')),
    new URLSearchParams(typeof search === 'string' ? search : '')
  )
  return { html: await previewList(await getDb(event), result.data, { origin: requireTrustedRequestOrigin(event) }, variables) }
})
