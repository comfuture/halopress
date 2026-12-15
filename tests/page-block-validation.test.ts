import { describe, expect, it } from 'vitest'

import { normalizeAuthoredDocument } from '../shared/authored-document'
import { resolvePageBlock } from '../shared/page-blocks'

function pageDocument(...content: Record<string, unknown>[]) {
  return { type: 'doc', content }
}

function pageBlock(component: string, attrs: Record<string, unknown> = {}) {
  return {
    type: 'pageBlock',
    attrs: {
      component,
      props: {},
      advanced: {},
      media: {},
      ...attrs
    }
  }
}

describe('stored page block rendering', () => {
  it('keeps legacy media URLs available to the canonical page renderer', () => {
    const document = pageDocument(pageBlock('pageHero', {
      props: { title: 'Legacy media' },
      media: {
        url: '/assets/legacy-hero/raw?width=1200#cover',
        alt: 'Legacy hero',
        width: 1200,
        height: 630
      }
    }))

    expect(resolvePageBlock((document.content[0] as any).attrs)).toMatchObject({
      status: 'known',
      media: {
        url: '/assets/legacy-hero/raw?width=1200#cover',
        alt: 'Legacy hero',
        width: 1200,
        height: 630
      }
    })
    expect(normalizeAuthoredDocument(document, { allowPageBlocks: true }).content).toEqual([{
      type: 'pageBlock',
      anchorId: 'halo-heading-legacy-media',
      attrs: {
        component: 'pageHero',
        props: { title: 'Legacy media', description: '' },
        advanced: {},
        media: (document.content[0] as any).attrs.media
      }
    }])
  })
})

describe('page block link safety', () => {
  it('rejects unsafe nested URLs in composite block props', () => {
    const unsafeSection = pageDocument(pageBlock('pageSection', {
      props: {
        title: 'Features',
        features: [{ title: 'Unsafe', to: 'javascript:alert(1)' }]
      }
    }))
    const unsafeLogos = pageDocument(pageBlock('pageLogos', {
      props: {
        title: 'Proof',
        items: [{ name: 'Unsafe', src: 'data:text/html;base64,WA==' }]
      }
    }))

    for (const doc of [unsafeSection, unsafeLogos]) {
      expect(resolvePageBlock(doc.content[0]?.attrs).status).toBe('malformed')
    }
  })
})
