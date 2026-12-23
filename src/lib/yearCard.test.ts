import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { closeYearCard, yearCardOn, yearSeason } from './yearCard'

const kept = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) })
afterEach(() => kept.clear())

const jan = (day: number, hour = 12) => new Date(2027, 0, day, hour).getTime()

describe('the way in to the year’s rewind', () => {
  it('goes away by itself after 15 January', () => {
    expect(yearSeason(new Date(2026, 11, 24).getTime())).toBe(true)
    expect(yearSeason(jan(15, 23))).toBe(true)
    expect(yearSeason(jan(16, 0))).toBe(false)
    expect(yearCardOn(jan(16, 0))).toBe(false)
  })

  it('stays closed on Home, and the front page keeps its button', () => {
    expect(yearCardOn(jan(2))).toBe(true)
    closeYearCard()
    expect(yearCardOn(jan(2))).toBe(false)
    expect(yearSeason(jan(2))).toBe(true)
  })

  it('has the same day and key on the loading screen', () => {
    const html = readFileSync('index.html', 'utf8')
    expect(html).toContain('new Date(2027, 0, 16)')
    expect(html).toContain("localStorage.getItem('rookahead.year') !== 'closed'")
  })
})
