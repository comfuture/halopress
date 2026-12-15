import { siteTemplates } from '../../../../shared/site-templates'
import { templateAdmin } from '../../../site/templates/admin'

export default defineEventHandler(async (event) => {
  await templateAdmin(event)
  return siteTemplates.map(({ id, name, description, version, publisher, schema, pages }) => ({
    id, name, description, version, publisher, schemaKey: schema.key,
    pages: pages.map(({ key, path, title }) => ({ key, path, title }))
  }))
})
