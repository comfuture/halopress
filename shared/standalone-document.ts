import type { AuthoredOutlineEntry, AuthoredSchemaField } from './authored-document'

export const STANDALONE_DOCUMENT_CONTRACT_VERSION = 2 as const
export const STANDALONE_DOCUMENT_STYLESHEET_REVISION = '5ef6f7a52f5753ef391385f5fed457cdb6e4a8353a1d8bec7ba107d64570645c'
export const STANDALONE_DOCUMENT_STYLESHEET_PATH = `/_halo/content/v2/${STANDALONE_DOCUMENT_STYLESHEET_REVISION}.css`

export type StandaloneDocumentRendering = {
  contractVersion: typeof STANDALONE_DOCUMENT_CONTRACT_VERSION
  stylesheets: string[]
  html: string
  outline: AuthoredOutlineEntry[]
}

export type StandaloneRichTextFieldRendering = {
  fieldId: string
  fieldKey: string
  html: string
  outline: AuthoredOutlineEntry[]
}

export type StandaloneStructuredContentRendering = {
  contractVersion: typeof STANDALONE_DOCUMENT_CONTRACT_VERSION
  stylesheets: string[]
  fields: Record<string, StandaloneRichTextFieldRendering>
  outline: AuthoredOutlineEntry[]
  truncated?: true
}

export type StandaloneSchemaField = AuthoredSchemaField
