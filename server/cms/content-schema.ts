import type { Db } from '../db/db'
import { badRequest, notFound } from '../utils/http'
import { getActiveSchema, getSchemaVersion } from './repo'

/** Schema publication never changes the contract of an existing article. */
export async function getContentSchema(db: Db, schemaKey: string, storedVersion: number) {
  // An inactive collection cannot accept new editorial mutations.
  const active = await getActiveSchema(db, schemaKey)
  if (!active?.registry) throw notFound('Active schema not found')
  if (!Number.isSafeInteger(storedVersion) || storedVersion < 1) {
    throw badRequest('Invalid content schema version')
  }
  const schema = active.version === storedVersion
    ? active
    : await getSchemaVersion(db, schemaKey, storedVersion)
  if (!schema?.registry) throw notFound('Content schema version not found')
  return { ...schema, registry: schema.registry }
}
