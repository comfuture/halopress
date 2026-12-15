import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'

const runtimeFiles = [
  'app/components/layout-renderer/LayoutRenderer.vue',
  'app/components/layout-renderer/LayoutBlock.ts',
  'app/components/layout-renderer/LayoutGroup.vue',
  'app/components/layout-renderer/LayoutComposition.vue',
  'server/site/layout.ts',
  'server/utils/layout-rendering.ts',
  'shared/layout-rendering.ts',
  'shared/site-layout-renderer.ts'
]

describe('persisted Layout runtime boundary', () => {
  it('keeps persisted rendering separate from Nuxt layouts and editor runtime', async () => {
    const sources = await Promise.all(runtimeFiles.map(async file => `${file}\n${await readFile(file, 'utf8')}`))
    const combined = sources.join('\n')
    expect(combined).not.toMatch(/layout-editor|LayoutCanvas|resolveComponent|import\(['"`].*\.vue|app\/layouts\//)
    expect(combined).not.toContain('SiteWorkspaceShell')
  })
})
