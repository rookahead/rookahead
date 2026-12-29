import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { load, type Settings } from './settings'
import { STORE_KEYS } from './syncBus'

const saved = new Map<string, string>()

beforeEach(() => {
  saved.clear()
  vi.stubGlobal('localStorage', { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v), removeItem: (k: string) => saved.delete(k) })
})
afterEach(() => vi.unstubAllGlobals())

const save = (s: Partial<Settings>) => saved.set(STORE_KEYS.settings, JSON.stringify(s))

describe('the board you pick', () => {
  it('stays after a reload when it’s the first thing you ever change', () => {
    save({ ...load(), boardTheme: 'graphite' })
    expect(load().boardTheme).toBe('graphite')
  })

  it('is the Theme board for settings from when Graphite was everyone’s', () => {
    save({ boardTheme: 'graphite' })
    expect(load().boardTheme).toBe('theme')
  })
})
