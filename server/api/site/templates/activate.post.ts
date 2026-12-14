import { readSelection, templateAdmin } from '../../../site/templates/admin'
import { activateTemplate } from '../../../utils/site-templates'

export default defineEventHandler(async (event) => {
  const { db, actorId } = await templateAdmin(event)
  const { template, selection } = await readSelection(event, true)
  return activateTemplate(event, db, template, selection, actorId)
})
