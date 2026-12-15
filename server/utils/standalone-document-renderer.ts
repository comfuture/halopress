import {
  createPortablePageRenderingForStandaloneV2,
  createPortableStructuredContentRenderingForStandaloneV2,
  normalizePortableOrigin
} from '~~/shared/portable-content'
import {
  STANDALONE_DOCUMENT_CONTRACT_VERSION,
  STANDALONE_DOCUMENT_STYLESHEET_PATH,
  type StandaloneDocumentRendering,
  type StandaloneSchemaField,
  type StandaloneStructuredContentRendering
} from '~~/shared/standalone-document'
import type { H3Event } from 'h3'
import { requireTrustedRequestOrigin } from './request-origin'

export type StandaloneOptions = { origin: string, colorMode?: 'default' | 'dark' | 'light' }

function standaloneStylesheetUrl(origin: string) {
  return new URL(STANDALONE_DOCUMENT_STYLESHEET_PATH, normalizePortableOrigin(origin)).href
}

export function createStandalonePageRendering(
  document: unknown,
  options: StandaloneOptions
): StandaloneDocumentRendering {
  const rendering = createPortablePageRenderingForStandaloneV2(document, options)
  return {
    contractVersion: STANDALONE_DOCUMENT_CONTRACT_VERSION,
    stylesheets: [standaloneStylesheetUrl(options.origin)],
    html: rendering.html,
    outline: rendering.outline
  }
}

export function createStandaloneStructuredContentRendering(
  content: Record<string, unknown>,
  fields: StandaloneSchemaField[],
  options: StandaloneOptions
): StandaloneStructuredContentRendering {
  const rendering = createPortableStructuredContentRenderingForStandaloneV2(content, fields, options)
  return {
    contractVersion: STANDALONE_DOCUMENT_CONTRACT_VERSION,
    stylesheets: [standaloneStylesheetUrl(options.origin)],
    fields: rendering.fields,
    outline: rendering.outline,
    ...(rendering.truncated ? { truncated: true as const } : {})
  }
}

export function createStandalonePageRenderingForEvent(event: H3Event, document: unknown) {
  return createStandalonePageRendering(document, { origin: requireTrustedRequestOrigin(event) })
}

export function createStandaloneStructuredRenderingForEvent(
  event: H3Event,
  content: Record<string, unknown>,
  fields: StandaloneSchemaField[]
) {
  return createStandaloneStructuredContentRendering(content, fields, {
    origin: requireTrustedRequestOrigin(event)
  })
}
