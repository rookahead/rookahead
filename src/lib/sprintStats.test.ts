import { describe, expect, it } from 'vitest'
import { sprintStats } from './sprintStats'

const entry = (solved: boolean, rating: number, ms?: number) => ({ solved, rating, ms })

describe('sprintStats', () => {
  it('counts the run: played, solved, the longest row, the time and the hardest solve', () => {
    const run = [entry(true, 600, 3000), entry(true, 660, 5000), entry(false, 900, 10_000), entry(true, 720, 6000)]
    expect(sprintStats(run)).toEqual({ played: 4, solved: 3, percent: 75, inARow: 2, ms: 24_000, perPuzzle: 6000, fastest: 3000, hardest: 720 })
  })

  it('has no time when a puzzle was played before times were kept', () => {
    expect(sprintStats([entry(true, 600), entry(true, 660, 5000)])).toMatchObject({ played: 2, ms: null, perPuzzle: null })
  })

  it('reads an empty run and one with nothing solved', () => {
    expect(sprintStats([])).toEqual({ played: 0, solved: 0, percent: 0, inARow: 0, ms: null, perPuzzle: null, fastest: null, hardest: null })
    expect(sprintStats([entry(false, 600, 2000)])).toMatchObject({ percent: 0, inARow: 0, fastest: null, hardest: null })
  })
})
