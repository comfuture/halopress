import { badRequest } from './http'

export function listWindow(query: Record<string, unknown>, defaultLimit: number, maximum: number) {
  const limit = Math.max(1, Math.min(Math.trunc(Number(query.limit)) || defaultLimit, maximum))
  const offset = Number(query.offset ?? 0)
  if (!Number.isSafeInteger(offset) || offset < 0 || (offset && query.cursor)) throw badRequest('Invalid offset')
  return { limit, offset }
}
