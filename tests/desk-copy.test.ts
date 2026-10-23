import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const projectRoot = join(import.meta.dirname, '..')

async function readProjectFile(path: string) {
  return await readFile(join(projectRoot, path), 'utf8')
}

describe('Desk product copy', () => {
  it('keeps implementation terms out of top-level navigation copy', async () => {
    const sources = await Promise.all([
      readProjectFile('app/pages/_desk/schemas/index.vue'),
      readProjectFile('app/pages/_desk/assets/index.vue'),
      readProjectFile('app/pages/_desk/pages/index.vue')
    ])
    const copy = sources.join('\n')

    expect(copy).not.toContain('immutable versions')
    expect(copy).not.toContain('R2 when configured')
    expect(copy).not.toContain('built with PageEditor')
  })
})
