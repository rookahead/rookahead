import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { keepAwake, keepAwakeInUse } from './awake'

/** A browser with a screen: how many locks hold it on. Hidden, it lets go of them all, as browsers do. */
let held: Set<object>
let page: EventTarget & { visibilityState: string }
const settle = () => vi.advanceTimersByTimeAsync(0)
const show = async (visible: boolean) => {
  page.visibilityState = visible ? 'visible' : 'hidden'
  if (!visible) held.clear()
  page.dispatchEvent(new Event('visibilitychange'))
  await settle()
}

beforeEach(() => {
  vi.useFakeTimers()
  held = new Set()
  page = Object.assign(new EventTarget(), { visibilityState: 'visible' })
  vi.stubGlobal('document', page)
  vi.stubGlobal('navigator', {
    wakeLock: {
      request: async () => {
        const lock = { release: async () => void held.delete(lock) }
        held.add(lock)
        return lock
      },
    },
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('keepAwake', () => {
  it('holds the screen on until let go, and again after the app was left', async () => {
    const release = keepAwake()
    await settle()
    expect(held.size).toBe(1)
    await show(false)
    expect(held.size).toBe(0)
    await show(true)
    expect(held.size).toBe(1)
    release()
    expect(held.size).toBe(0)
    await show(true)
    expect(held.size).toBe(0)
  })

  it('lets go of one granted too late', async () => {
    keepAwake()()
    await settle()
    expect(held.size).toBe(0)
  })

  it('does nothing where it isn’t supported', () => {
    vi.stubGlobal('navigator', {})
    expect(() => keepAwake()()).not.toThrow()
  })
})

describe('keepAwakeInUse', () => {
  it('gives the screen back after the limit without a touch, and holds it again at the next', async () => {
    const release = keepAwakeInUse(1000)
    await vi.advanceTimersByTimeAsync(900)
    page.dispatchEvent(new Event('pointerdown'))
    await vi.advanceTimersByTimeAsync(900)
    expect(held.size).toBe(1)
    await vi.advanceTimersByTimeAsync(200)
    expect(held.size).toBe(0)
    page.dispatchEvent(new Event('pointerdown'))
    await settle()
    expect(held.size).toBe(1)
    release()
    page.dispatchEvent(new Event('pointerdown'))
    await settle()
    expect(held.size).toBe(0)
  })
})
