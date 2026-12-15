import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

import { AuthHandler } from 'next-auth/core'
import { describe, expect, it } from 'vitest'

const projectRoot = resolve(import.meta.dirname, '..')

async function readProjectFiles() {
  const [
    packageText,
    lockfile
  ] = await Promise.all([
    readFile(resolve(projectRoot, 'package.json'), 'utf8'),
    readFile(resolve(projectRoot, 'pnpm-lock.yaml'), 'utf8')
  ])

  return {
    packageJson: JSON.parse(packageText),
    lockfile
  }
}

describe('dependency security contracts', () => {
  it('keeps the patched Sidebase Auth.js bridge exact and removes the Next.js peer tree', async () => {
    const { packageJson, lockfile } = await readProjectFiles()

    expect(packageJson.pnpm.patchedDependencies['next-auth@' + packageJson.dependencies['next-auth']]).toBeTruthy()
    expect(AuthHandler).toBeTypeOf('function')
    expect(lockfile).not.toMatch(/^ {2}next@/m)
  })

  it('keeps every Tiptap package on its aligned release line', async () => {
    const { packageJson, lockfile } = await readProjectFiles()
    const directEntries = Object.entries(packageJson.dependencies as Record<string, string>)
      .filter(([name]) => name.startsWith('@tiptap/'))
    const ordinaryDirectVersions = new Set(
      directEntries.filter(([name]) => name !== '@tiptap/y-tiptap').map(([, version]) => version)
    )

    expect(ordinaryDirectVersions.size).toBe(1)
    const locked = [...lockfile.matchAll(/^ {2}'@tiptap\/(?!y-tiptap@)[^@']+@([0-9.]+)':/gm)].map(match => match[1])
    expect(new Set(locked)).toEqual(ordinaryDirectVersions)
  })
})
