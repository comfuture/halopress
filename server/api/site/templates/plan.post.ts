import { readSelection, templateAdmin } from '../../../site/templates/admin'
import { prepareTemplate } from '../../../utils/site-templates'

export default defineEventHandler(async (event) => {
  const { db } = await templateAdmin(event)
  const { template, selection } = await readSelection(event)
  return (await prepareTemplate(db, template, selection)).plan
})
