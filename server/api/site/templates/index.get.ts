import { templateAdmin } from '../../../site/templates/admin'
import { templateStatus } from '../../../utils/site-templates'

export default defineEventHandler(async (event) => {
  const { db } = await templateAdmin(event)
  return templateStatus(db)
})
