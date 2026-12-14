import { computed, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'

function createNuxtLikeAsyncData<T>() {
  const state = {
    data: ref<T | null>(null),
    pending: ref(true),
    status: ref<'idle' | 'pending' | 'success' | 'error'>('pending'),
    error: ref<any>(null),
    refresh: vi.fn(async () => {}),
    execute: vi.fn(async () => {}),
    clear: vi.fn(() => {})
  }
  const promise = Object.assign(Promise.resolve(state), state)
  Object.defineProperties(promise, {
    then: { enumerable: true, value: promise.then.bind(promise) },
    catch: { enumerable: true, value: promise.catch.bind(promise) },
    finally: { enumerable: true, value: promise.finally.bind(promise) }
  })
  return {
    state,
    promise
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.resetModules()
})

describe('Layout assignment composables', () => {
  it('returns options synchronously without leaking the raw useFetch thenable', async () => {
    const { state, promise } = createNuxtLikeAsyncData<{
      modeEnabled: boolean
      items: Array<{ id: string, name: string, revision: number, status: 'ready' | 'repair-required' }>
    }>()
    vi.stubGlobal('computed', computed)
    vi.stubGlobal('useFetch', vi.fn(() => promise))

    const { useLayoutAssignmentOptions } = await import('../app/composables/useLayoutAssignmentOptions')
    const result = useLayoutAssignmentOptions()

    expect(Object.keys(promise)).toContain('then')
    expect(result).not.toHaveProperty('then')
    expect(result).not.toHaveProperty('catch')
    expect(result).not.toHaveProperty('finally')
    expect(await result).toBe(result)
    expect(result.data).toBe(state.data)
    expect(result.modeEnabled.value).toBe(false)
    expect(result.readyItems.value).toEqual([])

    state.data.value = {
      modeEnabled: true,
      items: [
        { id: 'ready-layout', name: 'Ready', revision: 2, status: 'ready' },
        { id: 'repair-layout', name: 'Repair', revision: 3, status: 'repair-required' }
      ]
    }
    expect(result.modeEnabled.value).toBe(true)
    expect(result.readyItems.value.map(item => item.id)).toEqual(['ready-layout'])
  })

  it('returns Site settings synchronously and updates caches after a typed save', async () => {
    const { state, promise } = createNuxtLikeAsyncData<any>()
    const response = {
      value: { version: 1, layoutId: 'layout-one' },
      configured: true,
      malformedStoredValue: false,
      storedLayoutId: 'layout-one',
      updatedAt: '2026-07-18T00:00:00.000Z',
      updatedBy: 'admin-1',
      modeEnabled: true,
      assignment: null
    }
    const fetch = vi.fn(async () => response)
    const refreshNuxtData = vi.fn(async () => {})
    vi.stubGlobal('ref', ref)
    vi.stubGlobal('useFetch', vi.fn(() => promise))
    vi.stubGlobal('$fetch', fetch)
    vi.stubGlobal('refreshNuxtData', refreshNuxtData)
    vi.stubGlobal('LAYOUT_ASSIGNMENT_OPTIONS_DATA_KEY', 'layout-assignment-options')

    const { useSiteLayoutAssignmentSettings } = await import('../app/composables/useSiteLayoutAssignmentSettings')
    const result = useSiteLayoutAssignmentSettings()

    expect(result).not.toHaveProperty('then')
    expect(result).not.toHaveProperty('catch')
    expect(result).not.toHaveProperty('finally')
    expect(await result).toBe(result)
    await result.saveLayoutAssignment('layout-one')
    expect(fetch).toHaveBeenCalledWith('/api/settings/site-layout', {
      method: 'PUT',
      body: { layoutId: 'layout-one' }
    })
    expect(state.data.value).toEqual(response)
    expect(refreshNuxtData).toHaveBeenCalledWith('layout-assignment-options')
    expect(result.saving.value).toBe(false)
  })
})
