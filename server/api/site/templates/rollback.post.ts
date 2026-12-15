import { readBody } from 'h3'
import { activationTokenSchema, templateAdmin } from '../../../site/templates/admin'
import { badRequest } from '../../../utils/http'
import { rollbackTemplate } from '../../../utils/site-templates'

export default defineEventHandler(async (event) => {
  const { db, actorId } = await templateAdmin(event)
  const parsed = activationTokenSchema.safeParse(await readBody(event))
  if (!parsed.success) throw badRequest('Review the current installation before reverting')
  return rollbackTemplate(event, db, parsed.data.token, actorId)
})
