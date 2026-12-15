import type { InjectionKey } from 'vue'
import type { LayoutDocument, LayoutParent, LayoutRegionKey, LayoutViewport } from '../../../shared/site-layout'
import type { LayoutRenderProjection } from '../../../shared/layout-rendering'

export type LayoutPreview = {
  projection: Extract<LayoutRenderProjection, { status: 'ready' }>
  bodyDocumentHtml: string
  html: string
}

export const layoutCanvasKey: InjectionKey<{
  document: LayoutDocument
  viewport: LayoutViewport
  selectedRegionId: LayoutRegionKey
  selectedElementId?: string
  result?: LayoutPreview
  region: (id: LayoutRegionKey) => void
  choose: (id: string) => void
  addChild: (parent: LayoutParent, button: HTMLElement) => void
  add: (id: LayoutRegionKey, button: HTMLElement) => void
}> = Symbol('layoutCanvas')
