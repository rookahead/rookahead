import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadTesters, onAndroid, saveTesters } from './testers'

describe('testing the Android app', () => {
  beforeEach(() => {
    const kept = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('starts at the first step, and after anything unreadable', () => {
    expect(loadTesters()).toEqual({ steps: [null, null], closed: false })
    for (const bad of ['{', '7', '{"steps":["nope"]}']) {
      localStorage.setItem('rookahead.testers', bad)
      expect(loadTesters()).toEqual({ steps: [null, null], closed: false })
    }
  })

  it('keeps how far they got', () => {
    saveTesters({ steps: ['done', 'opened'], closed: false })
    expect(loadTesters()).toEqual({ steps: ['done', 'opened'], closed: false })
  })

  it('puts the banner away once both steps are done', () => {
    saveTesters({ steps: ['done', 'done'], closed: false })
    expect(loadTesters().closed).toBe(true)
  })

  it('offers the app in an Android browser, not in the app or on an iPhone', () => {
    const on = (userAgent: string) => {
      vi.stubGlobal('navigator', { userAgent })
      return onAndroid()
    }
    expect(on('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/140 Mobile')).toBe(true)
    expect(on('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/140 Mobile RookaheadApp')).toBe(false)
    expect(on('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari')).toBe(false)
  })
})
