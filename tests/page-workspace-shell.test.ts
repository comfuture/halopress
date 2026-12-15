import { describe, expect, it } from 'vitest'
import { createUnsavedRouteLeaveDecision } from '../app/composables/useUnsavedNavigationGuard'

describe('page workspace shell', () => {
  it('waits for one custom confirmation and preserves every route-leave outcome', async () => {
    let dirty = false
    let allowNext = false
    let confirmationCalls = 0
    let resolveConfirmation: ((accepted: boolean) => void) | undefined
    const confirmDiscard = () => {
      confirmationCalls += 1
      return new Promise<boolean>((resolve) => {
        resolveConfirmation = resolve
      })
    }
    const decideRouteLeave = createUnsavedRouteLeaveDecision({
      isDirty: () => dirty,
      consumeAllowedNavigation: () => {
        if (!allowNext) return false
        allowNext = false
        return true
      },
      confirmDiscard
    })

    expect(await decideRouteLeave()).toBe(true)
    expect(confirmationCalls).toBe(0)

    dirty = true
    allowNext = true
    expect(await decideRouteLeave()).toBe(true)
    expect(confirmationCalls).toBe(0)

    const firstDecision = decideRouteLeave()
    const repeatedDecision = decideRouteLeave()
    expect(confirmationCalls).toBe(1)
    resolveConfirmation?.(false)
    expect(await firstDecision).toBe(false)
    expect(await repeatedDecision).toBe(false)

    const confirmedDecision = decideRouteLeave()
    expect(confirmationCalls).toBe(2)
    resolveConfirmation?.(true)
    expect(await confirmedDecision).toBe(true)
  })
})
