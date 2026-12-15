import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = resolve(import.meta.dirname, '..')

describe('approved HaloPress brand application', () => {
  it('publishes the approved favicon and artwork family', () => {
    for (const path of [
      'public/favicon.ico',
      'public/favicon.png',
      'public/apple-touch-icon.png',
      'public/branding/halopress-mark-256.png',
      'public/branding/halopress-brand-artwork-light.png',
      'public/branding/halopress-brand-artwork-dark.png',
      'public/branding/halopress-social-card.png',
      'public/branding/halopress-install-wizard-journey.png'
    ]) {
      expect(existsSync(resolve(root, path)), path).toBe(true)
    }
  })
})
