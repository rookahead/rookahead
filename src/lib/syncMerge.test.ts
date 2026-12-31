import { describe, expect, it } from 'vitest'
import type { PlayedGame } from './games'
import type { PuzzleProgress } from './puzzleStore'
import type { CachedReview } from './reviewCache'
import { DEFAULT_SETTINGS } from './settings'
import { mergeGames, mergePuzzles, mergeReviews, mergeSettings, mergeStore } from './syncMerge'

const game = (id: string, endedAt: number) => ({ id, endedAt, pgn: '' }) as PlayedGame
const review = (at: number, token = 't'): CachedReview => ({ token, white: 'A', black: 'B', accuracy: { white: 1, black: 2 }, brilliant: { white: 0, black: 0 }, at })
const progress = (p: Partial<PuzzleProgress>): PuzzleProgress => ({
  rating: 1500,
  played: 0,
  solved: 0,
  streak: 0,
  bestStreak: 0,
  sprintBest: {},
  prefs: { autoNext: false, difficulty: 'normal', rated: true, coachHint: true, animations: true },
  seen: [],
  mistakesSolved: [],
  xp: 0,
  recent: [],
  ...p,
})

describe('mergeGames', () => {
  it('unions by id, newest first', () => {
    const merged = mergeGames([game('a', 3), game('b', 1)], [game('c', 2), game('a', 3)])
    expect(merged.map((g) => g.id)).toEqual(['a', 'c', 'b'])
  })

  it('keeps 200', () => {
    const many = Array.from({ length: 150 }, (_, i) => game(`l${i}`, i))
    const more = Array.from({ length: 150 }, (_, i) => game(`r${i}`, 1000 + i))
    expect(mergeGames(many, more)).toHaveLength(200)
    expect(mergeGames(many, more)[0].id).toBe('r149')
  })

  it('treats missing sides as empty', () => {
    expect(mergeGames(null, [game('a', 1)]).map((g) => g.id)).toEqual(['a'])
  })
})

describe('mergeReviews', () => {
  it('unions by key and keeps the newer entry', () => {
    const merged = mergeReviews({ x: review(1, 'old'), y: review(5) }, { x: review(2, 'new'), z: review(3) })
    expect(Object.keys(merged).sort()).toEqual(['x', 'y', 'z'])
    expect(merged.x.token).toBe('new')
  })

  it('keeps the 300 newest', () => {
    const local = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`l${i}`, review(i)]))
    const remote = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`r${i}`, review(1000 + i)]))
    const merged = mergeReviews(local, remote)
    expect(Object.keys(merged)).toHaveLength(300)
    expect(merged.r0).toBeDefined()
    expect(merged.l0).toBeUndefined()
  })
})

describe('mergePuzzles', () => {
  it('keeps both devices\' finished puzzles once each, in order', () => {
    const a = { line: 'a', won: true, at: 1, kind: 'rated' as const }
    const b = { line: 'b', won: false, at: 2, kind: 'daily' as const }
    const c = { line: 'c', won: true, at: 3, kind: 'rated' as const }
    expect(mergePuzzles(progress({ history: [a, c] }), progress({ history: [a, b] })).history).toEqual([a, b, c])
    expect(mergePuzzles(progress({}), progress({ history: [b] })).history).toEqual([b])
  })

  it('keeps every day either device has, one both have from the busier', () => {
    const m = mergePuzzles(progress({ byDay: { 1: [1500, 2, 1], 2: [1520, 5, 4] } }), progress({ byDay: { 2: [1490, 1, 0], 3: [1530, 1, 1] } }))
    expect(m.byDay).toEqual({ 1: [1500, 2, 1], 2: [1520, 5, 4], 3: [1530, 1, 1] })
  })

  it('takes the rating from the side with more puzzles played', () => {
    const local = progress({ rating: 1400, played: 10, solved: 5, streak: 1, prefs: { autoNext: true, difficulty: 'easier', rated: true, coachHint: true, animations: true } })
    const remote = progress({ rating: 1700, played: 30, solved: 20, streak: 4 })
    const m = mergePuzzles(local, remote)
    expect([m.rating, m.played, m.solved, m.streak]).toEqual([1700, 30, 20, 4])
    expect(m.prefs).toEqual(remote.prefs)
  })

  it('keeps local on a tie', () => {
    expect(mergePuzzles(progress({ rating: 1600, played: 3 }), progress({ rating: 1450, played: 3 })).rating).toBe(1600)
  })

  it('takes the best of the bests and unions the ids', () => {
    const local = progress({ bestStreak: 9, sprintBest: { '3min': 12 }, seen: ['a', 'b'], mistakesSolved: ['m1'] })
    const remote = progress({ bestStreak: 4, sprintBest: { '3min': 15, survival: 7 }, seen: ['b', 'c'], mistakesSolved: ['m2'] })
    const m = mergePuzzles(local, remote)
    expect(m.bestStreak).toBe(9)
    expect(m.sprintBest).toEqual({ '3min': 15, survival: 7 })
    expect(m.seen).toEqual(['b', 'c', 'a'])
    expect(m.mistakesSolved.sort()).toEqual(['m1', 'm2'])
  })

  it('takes what you last did with each type of mistake', () => {
    expect(mergePuzzles(progress({ mistakeIds: ['a', 'c'] }), progress({ mistakeIds: ['a', 'b'] })).mistakeIds).toEqual(['a', 'b', 'c'])
    const local = progress({ mistakesCleared: { positional: { at: 5, games: [] }, gavePiece: { at: 1, games: ['a'] } } })
    const remote = progress({ mistakesCleared: { positional: { at: 3, games: ['a'] }, gavePiece: { at: 2, games: ['a', 'b'] }, missedMate: { at: 1, games: ['c'] } } })
    const merged = { positional: { at: 5, games: [] }, gavePiece: { at: 2, games: ['a', 'b'] }, missedMate: { at: 1, games: ['c'] } }
    expect(mergePuzzles(local, remote).mistakesCleared).toEqual(merged)
    expect(mergePuzzles(remote, local).mistakesCleared).toEqual(merged)
    expect(mergePuzzles(local, progress({})).mistakesCleared).toEqual(local.mistakesCleared)
  })

  it('keeps the later day streak, and the higher count on the same day', () => {
    expect(mergePuzzles(progress({ days: { last: 10, count: 2, best: 8 } }), progress({ days: { last: 12, count: 1, best: 3 } })).days).toEqual({ last: 12, count: 1, best: 8 })
    expect(mergePuzzles(progress({ days: { last: 12, count: 5, best: 5 } }), progress({ days: { last: 12, count: 2, best: 6 } })).days).toEqual({ last: 12, count: 5, best: 6 })
    expect(mergePuzzles(progress({}), progress({ days: { last: 1, count: 1, best: 1 } })).days).toEqual({ last: 1, count: 1, best: 1 })
  })

  it('merges the visit streak like the puzzle streak', () => {
    const m = mergePuzzles(progress({ visits: { last: 20, count: 3, best: 3, recent: [18, 19, 20] } }), progress({ visits: { last: 19, count: 6, best: 6, recent: [19] } }))
    // Days 14 to 19 on one, 18 to 20 on the other: seven in a row.
    expect(m.visits).toEqual({ last: 20, count: 7, best: 7, recent: [14, 15, 16, 17, 18, 19, 20] })
  })

  it('unions the recent days with a solve', () => {
    const m = mergePuzzles(progress({ days: { last: 12, count: 2, best: 2, recent: [11, 12] } }), progress({ days: { last: 9, count: 1, best: 3, recent: [5, 9] } }))
    expect(m.days).toEqual({ last: 12, count: 2, best: 3, recent: [5, 9, 11, 12] })
  })

  it("keeps today's mistake count from the later day, or the higher count", () => {
    expect(mergePuzzles(progress({ today: { day: 4, mistakes: 3 } }), progress({ today: { day: 5, mistakes: 1 } })).today).toEqual({ day: 5, mistakes: 1 })
    expect(mergePuzzles(progress({ today: { day: 5, mistakes: 1 } }), progress({ today: { day: 5, mistakes: 2 } })).today).toEqual({ day: 5, mistakes: 2 })
    expect(mergePuzzles(progress({}), progress({ today: { day: 5, mistakes: 2 } })).today).toEqual({ day: 5, mistakes: 2 })
  })

  it('keeps the later daily result and the local puzzle on the board', () => {
    const local = progress({ daily: { day: 5, result: 'failed' }, current: { line: 'local' } })
    const remote = progress({ played: 50, daily: { day: 6, result: 'solved' }, current: { line: 'remote' } })
    const m = mergePuzzles(local, remote)
    expect(m.daily).toEqual({ day: 6, result: 'solved' })
    expect(m.current).toEqual({ line: 'local' })
  })

  it('merges the daily log day by day', () => {
    const local = progress({ dailyLog: { 1: { misses: 0, result: 'solved', onDay: true }, 2: { misses: 1, result: 'solved', onDay: false }, 3: { misses: 2 }, 4: { misses: 3 } } })
    const remote = progress({ dailyLog: { 1: { misses: 2, result: 'seen', onDay: true }, 3: { misses: 1 }, 4: { misses: 0, result: 'solved', onDay: true } } })
    expect(mergePuzzles(local, remote).dailyLog).toEqual({
      1: { misses: 2, result: 'seen', onDay: true },
      2: { misses: 1, result: 'solved', onDay: false },
      3: { misses: 2 },
      4: { misses: 0, result: 'solved', onDay: true },
    })
    expect(mergePuzzles(progress({}), remote).dailyLog).toEqual(remote.dailyLog)
  })
})

describe('mergeSettings', () => {
  it('lets the more recent side win but keeps the local engine', () => {
    const local = { ...DEFAULT_SETTINGS, boardTheme: 'green' as const, engine: 'full' as const }
    const remote = { ...DEFAULT_SETTINGS, boardTheme: 'brown' as const, engine: 'lite' as const }
    expect(mergeSettings(local, remote, 200, 100)).toMatchObject({ boardTheme: 'green', engine: 'full' })
    expect(mergeSettings(local, remote, 100, 200)).toMatchObject({ boardTheme: 'brown', engine: 'full' })
  })
})

describe('mergeStore', () => {
  it('passes the other side through when one is missing', () => {
    expect(mergeStore('settings', null, { appearance: 'light' }, 0, 0)).toEqual({ appearance: 'light' })
    expect(mergeStore('puzzles', { rating: 1 }, null, 0, 0)).toEqual({ rating: 1 })
  })
})

describe('mergePuzzles XP', () => {
  it('keeps the larger XP', () => {
    expect(mergePuzzles(progress({ xp: 40, played: 9 }), progress({ xp: 70, played: 3 })).xp).toBe(70)
  })
})

describe('mergePuzzles themes', () => {
  it('keeps the more-played side of each theme', () => {
    const local = progress({ themes: { fork: { solved: 3, played: 5 }, pin: { solved: 1, played: 1 } } })
    const remote = progress({ themes: { fork: { solved: 2, played: 4 }, skewer: { solved: 2, played: 2 } } })
    expect(mergePuzzles(local, remote).themes).toEqual({ fork: { solved: 3, played: 5 }, pin: { solved: 1, played: 1 }, skewer: { solved: 2, played: 2 } })
    expect(mergePuzzles(progress({}), remote).themes).toEqual(remote.themes)
  })
})
