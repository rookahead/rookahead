import { describe, expect, it } from 'vitest'
import { localNoon } from './puzzles'
import { addVisits, parseProgress } from './puzzleStore'
import type { CachedReview } from './reviewCache'
import { daysWithSomethingDone } from './visits'

describe('days with something done', () => {
  const progress = parseProgress({
    days: { last: 340, count: 2, best: 2, recent: [330, 339, 340] },
    byDay: { 320: [1500, 3, 2] },
    history: [{ line: 'x', won: true, at: localNoon(325), kind: 'rated' }, { line: 'y', won: true, kind: 'rated' }],
    visits: { last: 341, count: 1, best: 1, recent: [341] },
  })
  const reviews = { a: { at: localNoon(311) }, b: { at: localNoon(400) } } as unknown as Record<string, CachedReview>

  it('takes puzzles, reviews and the puzzle streak, and nothing after today', () => {
    expect(daysWithSomethingDone(progress, reviews, 341).sort((a, b) => a - b)).toEqual([311, 320, 325, 330, 339, 340])
  })

  it('joins them to the visits', () => {
    expect(addVisits(progress, daysWithSomethingDone(progress, reviews, 341)).visits).toMatchObject({ last: 341, count: 3, best: 3 })
  })
})
