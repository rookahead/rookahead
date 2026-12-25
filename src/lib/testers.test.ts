import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadTesters, saveTesters } from './testers'

describe('testing the Android app', () => {
  beforeEach(() => {
    const kept = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('starts at the first step, and after anything unreadable', () => {
    expect(loadTesters()).toEqual({ steps: [null, null, null] })
    for (const bad of ['{', '7', '{"steps":["nope"]}']) {
      localStorage.setItem('rookahead.testers', bad)
      expect(loadTesters()).toEqual({ steps: [null, null, null] })
    }
  })

  it('keeps how far they got', () => {
    saveTesters({ steps: ['done', 'opened', null] })
    expect(loadTesters()).toEqual({ steps: ['done', 'opened', null] })
  })

  it('reads what was kept when joining and installing were one step', () => {
    localStorage.setItem('rookahead.testers', '{"steps":["done","done"]}')
    expect(loadTesters().steps).toEqual(['done', 'done', 'done'])
    localStorage.setItem('rookahead.testers', '{"steps":["done","opened"]}')
    expect(loadTesters().steps).toEqual(['done', 'opened', null])
  })
})
