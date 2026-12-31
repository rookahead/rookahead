import { describe, expect, it } from 'vitest'
import { STORIES } from './dailyStories'
import { parsePuzzleLine, positionAfter } from './puzzles'

describe('the famous games', () => {
  for (const [day, s] of Object.entries(STORIES)) {
    it(`${day}: ${s.from}`, () => {
      const p = parsePuzzleLine(s.line)!
      expect(p).not.toBeNull()
      // It ends on a move of yours, every move can be played, and a mate is one, in as many moves as it says.
      expect(p.moves.length % 2).toBe(0)
      const end = positionAfter(p, p.moves)
      const mate = p.themes.map((t) => /^mateIn(\d)$/.exec(t)?.[1]).find(Boolean)
      expect(end.isCheckmate()).toBe(Boolean(mate))
      if (mate) expect(p.moves.length / 2).toBe(Number(mate))
      const words = [...s.before, ...s.after].join(' ')
      expect(words).not.toMatch(/\b[KQRBN]?[a-h]?x?[a-h][1-8]\b/)
      expect(words).not.toContain("'")
    })
  }

  it('has a game a day, none twice', () => {
    const days = Object.keys(STORIES).map(Number)
    expect(days).toEqual(days.map((_, i) => days[0] + i))
    expect(new Set(Object.values(STORIES).map((s) => s.line.split(' ')[0])).size).toBe(days.length)
  })
})
