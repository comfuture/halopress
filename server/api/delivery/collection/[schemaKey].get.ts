import { collectionPath } from '../../../../shared/public-routing'
import { getRequestURL } from 'h3'
import { ZodError } from 'zod'
import { parseCollectionQuery, CollectionFilterError } from '../../../../shared/collection-filters'
import { resolveCollectionDesign } from '../../../../shared/collection-design'
import { collectionKeywordFilterFields } from '../../../../shared/collection-keyword-search'
import { resolveSchemaPresentation } from '../../../../shared/schema-presentation'
import { getDb, getRawDb } from '../../../db/db'
import { getActiveSchema } from '../../../cms/repo'
import { resolvePublicRoute } from '../../../cms/public-routes'
import { getPublishedSchemaFields, assertPublishedFieldCompatibility } from '../../../cms/published-search'
import { listPublishedCollection, parseKeywordRequest } from '../../../cms/keyword-search'
import { applyLifecyclePublicDeliveryHeaders, applyPrivateDeliveryHeaders } from '../../../utils/delivery-policy'
import { badRequest, notFound } from '../../../utils/http'

export default defineEventHandler(async (event) => {
  applyPrivateDeliveryHeaders(event)
  const db = await getDb(event)
  const key = event.context.params?.schemaKey
  if (!key || !/^[a-z0-9_]+$/.test(key)) throw notFound('Collection not found')
  const route = await resolvePublicRoute(db, collectionPath(key))
  if (route?.documentKind !== 'schema' || route.documentId !== key) throw notFound('Collection not found')
  const schema = await getActiveSchema(db, key)
  if (!schema?.registry) throw notFound('Collection not found')
  const { fields } = schema.registry
  try {
    const { filters, selections, extras, labels } = parseCollectionQuery(fields, getRequestURL(event).searchParams)
    if (filters.length) {
      const publishedSchemas = await getPublishedSchemaFields(db, key, 'published')
      for (const filter of filters) {
        const field = fields.find(candidate => candidate.fieldId === filter.fieldId)!
        assertPublishedFieldCompatibility({
          config: { ...field, fieldKey: field.key },
          publishedSchemas,
          capability: 'filterable'
        })
      }
    }
    const single = filters.length === 1 && labels.length === 1 ? filters[0] : undefined
    const design = resolveCollectionDesign(schema.registry.presentation?.collectionDesigns,
      single?.fieldId, Object.values(selections)[0]?.[0])
    const order = extras.order ?? design.order ?? 'desc'
    if (order !== 'desc' && order !== 'asc') throw badRequest('Invalid order')
    const request = parseKeywordRequest({
      contractVersion: 2, schemaKeys: [key], filters,
      query: extras.q ?? '',
      limit: extras.pageSize == null ? design.pageSize ?? 20 : Number(extras.pageSize),
      cursor: extras.cursor || null
    })
    const results = await listPublishedCollection(await getRawDb(event), request, order)
    const facets = collectionKeywordFilterFields(fields).flatMap(field =>
      field.kind === 'enum' && field.enumValues?.length
        ? [{ key: field.key, label: field.title || field.key, options: field.enumValues, multiple: field.search?.mode === 'exact_set' || field.search?.mode === 'exact' }]
        : [])
    applyLifecyclePublicDeliveryHeaders(event)
    return {
      ...results, selections, extras, facets,
      title: schema.title, description: schema.ast.description,
      heading: labels.length ? labels.join(' · ') : schema.title,
      design: { template: resolveSchemaPresentation(schema.registry).collectionTemplate, ...design }
    }
  } catch (error) {
    if (error instanceof CollectionFilterError) throw badRequest(error.message)
    if (error instanceof ZodError) throw badRequest('Invalid collection query')
    throw error
  }
})
