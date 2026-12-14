import { applyPortableStylesheetHeaders } from '../../../../utils/portable-content-delivery'

export default defineEventHandler(async (event) => {
  const stylesheet = await useStorage('assets:server').getItem<string>('standalone-document-v2-6d010ca6e3a8523dfa95f6173f8896c6347663a32f85d498273dfa831bfd3fa6.css')
  if (typeof stylesheet !== 'string') {
    throw createError({ statusCode: 500, statusMessage: 'Standalone document stylesheet unavailable' })
  }
  if (applyPortableStylesheetHeaders(event, stylesheet)) return
  return stylesheet
})
