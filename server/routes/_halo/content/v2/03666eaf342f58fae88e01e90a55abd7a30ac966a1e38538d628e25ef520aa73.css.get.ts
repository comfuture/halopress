import { applyPortableStylesheetHeaders } from '../../../../utils/portable-content-delivery'

export default defineEventHandler(async (event) => {
  const assets = useStorage('assets:server')
  const [base, composition] = await Promise.all([
    assets.getItem<string>('standalone-document-v2.css'),
    assets.getItem<string>('composition.css')
  ])
  if (typeof base !== 'string' || typeof composition !== 'string') {
    throw createError({ statusCode: 500, statusMessage: 'Standalone document stylesheet unavailable' })
  }
  const stylesheet = base + composition
  if (applyPortableStylesheetHeaders(event, stylesheet)) return
  return stylesheet
})
