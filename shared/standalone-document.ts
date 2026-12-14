import type { AuthoredOutlineEntry, AuthoredSchemaField } from './authored-document'

export const STANDALONE_DOCUMENT_CONTRACT_VERSION = 2 as const
export const STANDALONE_DOCUMENT_STYLESHEET_REVISION = '4e9cff8e3bfcf6446e8a80fd7eb6fce55ccd86a6d6a74dead340d0794edec57b'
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
