import { readBody, setHeader } from 'h3'
import { parseKeywordRequest, searchPublishedContent } from '../cms/keyword-search'
import { getRawDb } from '../db/db'
import { badRequest } from '../utils/http'
import { getSchemaRoleKey } from '../utils/schema-permission'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  let request
  try {
    request = parseKeywordRequest(body)
  } catch {
    throw badRequest('Invalid search request (contractVersion 2 required)')
  }
  const roleKey = await getSchemaRoleKey(event)
  const result = await searchPublishedContent(await getRawDb(event), request, { roleKey, admin: roleKey === 'admin' })
  setHeader(event, 'Cache-Control', 'private, no-store')
  setHeader(event, 'Vary', 'Cookie')
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  return result
})
