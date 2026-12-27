import { describe, expect, it } from 'vitest'
import { AGAIN_MS, APART_MS, shakeIn } from './shake'

describe('shakeIn', () => {
  const at = 1_000_000_000
  const last = { at, ids: ['a', 'b'] }

  it('stays still with nothing unread', () => {
    expect(shakeIn([], null, at)).toBeNull()
    expect(shakeIn([], last, at + AGAIN_MS)).toBeNull()
  })

  it('shakes at once the first time', () => {
    expect(shakeIn(['a'], null, at)).toBe(0)
  })

  it('leaves the same unread things alone for hours, then shakes again', () => {
    expect(shakeIn(['a', 'b'], last, at + 60_000)).toBe(AGAIN_MS - 60_000)
    expect(shakeIn(['b'], last, at + AGAIN_MS + 5)).toBe(0) // one of them read since: still nothing new
  })

  it('shakes for something new, a minute apart at least', () => {
    expect(shakeIn(['a', 'c'], last, at + 10_000)).toBe(APART_MS - 10_000)
    expect(shakeIn(['c'], last, at + APART_MS)).toBe(0) // as many as before, but another one
  })

  it('does not wait for a clock that was set back', () => {
    expect(shakeIn(['a'], last, at - AGAIN_MS)).toBe(0)
  })
})
