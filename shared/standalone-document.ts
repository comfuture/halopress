import type { AuthoredOutlineEntry, AuthoredSchemaField } from './authored-document'

export const STANDALONE_DOCUMENT_CONTRACT_VERSION = 2 as const
export const STANDALONE_DOCUMENT_STYLESHEET_REVISION = 'a794815116341b5776952a24370950ce357ad327925d6169ff37477fb00e4fd1'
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
