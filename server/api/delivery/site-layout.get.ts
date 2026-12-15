import { applyLifecyclePublicDeliveryHeaders } from '../../utils/delivery-policy'
import { resolvePublicLayoutRendering } from '../../utils/layout-rendering'

export default defineEventHandler(async (event) => {
  const projection = await resolvePublicLayoutRendering(event, {
    visibility: 'public', documentKind: 'site', documentId: 'site',
    schemaKey: null, schemaVersion: null, canonicalPath: '/'
  })
  applyLifecyclePublicDeliveryHeaders(event)
  return projection
})
