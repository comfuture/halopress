import { computed, reactive, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useCreateDocument } from '../app/composables/useCreateDocument'
import { stableStringify } from '../app/utils/stableStringify'

afterEach(() => vi.unstubAllGlobals())

function setup() {
  const state = reactive({ title: '', layoutId: null as string | null })
  const request = vi.fn().mockResolvedValue({ id: 'abc', revision: 3 })
  const navigate = vi.fn()
  const message = vi.fn()
  const validate = vi.fn().mockResolvedValue(true)
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('stableStringify', stableStringify)
  vi.stubGlobal('useToast', () => ({ add: message }))
  vi.stubGlobal('useUnsavedNavigationGuard', () => ({ allowNextNavigation: vi.fn() }))
  vi.stubGlobal('navigateTo', navigate)
  vi.stubGlobal('$fetch', request)
  const editor = useCreateDocument({
    endpoint: '/api/page', destination: '/_desk/pages', snapshot: () => ({ ...state }), validate
  })
  return { ...editor, request, navigate, message, state, validate }
}

describe('first publication', () => {
  it('takes one draft and publishes its revision even when Save is pressed during validation', async () => {
    const editor = setup()
    editor.state.layoutId = 'magazine'
    await Promise.all([editor.create('publish'), editor.create('save')])
    expect(editor.request.mock.calls).toEqual([
      ['/api/page', { method: 'POST', body: { title: '', layoutId: 'magazine' } }],
      ['/api/page/abc/publish', { method: 'POST', body: { title: '', layoutId: 'magazine', revision: 3 } }]
    ])
    expect(editor.navigate).toHaveBeenCalledExactlyOnceWith('/_desk/pages/abc')
  })

  it('opens the saved draft on publication failure and reports the failure', async () => {
    const editor = setup()
    editor.state.title = 'Article'
    editor.request.mockResolvedValueOnce({ id: 'saved', revision: 1 }).mockRejectedValueOnce(new Error('Unavailable'))
    await editor.create('publish')
    expect(editor.navigate).toHaveBeenCalledExactlyOnceWith('/_desk/pages/saved')
    expect(editor.message).toHaveBeenCalledWith(expect.objectContaining({ color: 'error' }))
  })

  it('leaves invalid or failed edits retryable and never publishes on Save', async () => {
    const editor = setup()
    editor.state.title = 'Draft'
    editor.validate.mockResolvedValueOnce(false)
    await editor.create('publish')
    expect(editor.request).not.toHaveBeenCalled()
    editor.request.mockRejectedValueOnce(new Error('Unavailable'))
    await editor.create('save')
    expect(editor.navigate).not.toHaveBeenCalled()
    expect(editor.isDirty.value).toBe(true)
    await editor.create('save')
    expect(editor.navigate).toHaveBeenCalledExactlyOnceWith('/_desk/pages/abc')
    expect(editor.request.mock.calls.map(([path]) => path)).toEqual(['/api/page', '/api/page'])
  })
})
