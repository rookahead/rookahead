import { describe, expect, it } from 'vitest'
import { puzzlePoints, puzzleTimes } from '../components/PuzzleStats'
import { localDayNumber } from './puzzles'
import { clearMistakes, addVisits, dailyDone, dailyMiss, dayStreak, loadProgress, noteVisit, parseProgress, recordDay, recordMistakeSolved, recordRated, recordSprint, recordVisit, saveProgress, solvedOn, startRated, SEEN_LIMIT, tallyThemes, visitedDays, visitStreak, restoreMistakes } from './puzzleStore'

function memoryStorage(): Storage {
  const data = new Map<string, string>()
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, String(v)),
    removeItem: (k) => void data.delete(k),
    clear: () => data.clear(),
    key: (i) => [...data.keys()][i] ?? null,
    get length() {
      return data.size
    },
  }
}

const LINE = 'XPBtt r3r1k1/pp3p1R/2nb1p2/8/4B1N1/4P3/PP3P2/2K5_b_-_-_0_25 d6e5,g4h6,g8f8,h7f7 1500 mate,mateIn2'

describe('puzzle history', () => {
  it('keeps each finished rated puzzle with its time and the rating after it', () => {
    const p = recordRated(startRated(loadProgress(memoryStorage()), LINE), true, 1, 5000)
    expect(p.history).toEqual([{ line: LINE, won: true, at: 5000, kind: 'rated', rating: 1530 }])
    // Counted once: the same result again adds nothing.
    expect(recordRated(p, true, 1, 6000).history).toHaveLength(1)
  })

  it('keeps the daily puzzle once it is over, solved or seen', () => {
    const p = parseProgress({})
    expect(dailyDone(p, 3, 'seen', 3, LINE, 7000).history).toEqual([{ line: LINE, won: false, at: 7000, kind: 'daily' }])
    expect(dailyDone(p, 3, 'solved', 3).history).toBeUndefined()
  })

  it('starts from the last results that have their puzzle, and drops bad entries', () => {
    expect(parseProgress({ recent: [{ id: 'a', won: true, line: LINE }, { id: 'b', won: false }] }).history).toEqual([{ line: LINE, won: true, kind: 'rated' }])
    expect(parseProgress({ history: [{ line: LINE, won: false, at: 9, kind: 'daily' }, { line: 3 }, null] }).history).toEqual([{ line: LINE, won: false, at: 9, kind: 'daily' }])
  })
})

describe('puzzles by day', () => {
  it('keeps each day’s rating, tried and solved', () => {
    const first = recordRated(startRated(loadProgress(memoryStorage()), LINE), true, 40, 5000)
    const second = recordRated({ ...first, current: { line: LINE } }, false, 40, 6000)
    const next = recordRated({ ...second, current: { line: LINE } }, true, 41, 7000)
    expect(next.byDay).toEqual({ 40: [Math.round(second.rating), 2, 1], 41: [Math.round(next.rating), 1, 1] })
    expect(parseProgress(JSON.parse(JSON.stringify(next))).byDay).toEqual(next.byDay)
  })

  it('starts from the days the history has, and drops bad ones', () => {
    const at = new Date(2026, 11, 3, 22).getTime()
    const day = localDayNumber(new Date(at))
    expect(parseProgress({ history: [{ line: LINE, won: true, at, kind: 'rated', rating: 1905.4 }, { line: LINE, won: true, at, kind: 'daily' }] }).byDay).toEqual({ [day]: [1905, 1, 1] })
    expect(parseProgress({ byDay: { 5: [1500, 2, 1], 6: ['x', 1, 1], no: [1, 1, 1] } }).byDay).toEqual({ 5: [1500, 2, 1] })
  })

  it('draws the days from before the history, then each puzzle in it', () => {
    const at = new Date(2026, 11, 3, 22).getTime()
    const day = localDayNumber(new Date(at))
    const p = parseProgress({ history: [{ line: LINE, won: true, at, kind: 'rated', rating: 1905 }], byDay: { [day - 9]: [1800, 3, 2], [day]: [1905, 4, 4] } })
    expect(puzzlePoints(p).map((x) => x.rating)).toEqual([1800, 1905])
    expect(localDayNumber(new Date(puzzlePoints(p)[0].at))).toBe(day - 9)
    expect(puzzleTimes(p)).toHaveLength(4)
  })
})

describe('puzzle progress', () => {
  it('starts at 1500 and survives bad data', () => {
    const s = memoryStorage()
    expect(loadProgress(s).rating).toBe(1500)
    s.setItem('rookahead.puzzles.v1', '{nope')
    expect(loadProgress(s)).toMatchObject({ rating: 1500, played: 0, seen: [], mistakesSolved: [] })
    s.setItem('rookahead.puzzles.v1', JSON.stringify({ rating: 'high', seen: 'x' }))
    expect(loadProgress(s)).toMatchObject({ rating: 1500, seen: [] })
  })

  it('saves and loads', () => {
    const s = memoryStorage()
    const p = recordRated(startRated(loadProgress(s), LINE), true)
    saveProgress(p, s)
    expect(loadProgress(s)).toMatchObject({ rating: 1530, played: 1, solved: 1, streak: 1, seen: ['XPBtt'] })
  })

  it('earns XP from rated puzzles only: a solve, more above your rating, a little for a miss', () => {
    const p = { ...loadProgress(memoryStorage()), xp: 0 }
    // LINE is rated 1500: above a 1400, level with the 1500 start.
    expect(recordRated(startRated({ ...p, rating: 1400 }, LINE), true).xp).toBe(15)
    expect(recordRated(startRated(p, LINE), true).xp).toBe(10)
    expect(recordRated(startRated(p, LINE), false).xp).toBe(2)
    expect(recordSprint(p, '3min', 4).progress.xp).toBe(0)
    expect(recordMistakeSolved(p, 'm1', 100).xp).toBe(0)
  })

  it('starts XP from earlier progress', () => {
    const s = memoryStorage()
    s.setItem('rookahead.puzzles.v1', JSON.stringify({ played: 15, solved: 10 }))
    expect(loadProgress(s).xp).toBe(90)
  })

  it('keeps the last twenty rated results, oldest first, each with its puzzle', () => {
    let p = loadProgress(memoryStorage())
    for (let i = 0; i < 22; i++) p = recordRated(startRated(p, LINE.replace('XPBtt', `p${i}`)), i % 3 !== 0)
    expect(p.recent).toHaveLength(20)
    expect(p.recent[0]).toMatchObject({ id: 'p2', won: true })
    expect(p.recent[19]).toMatchObject({ id: 'p21', won: false })
    expect(p.recent[19].line).toBe(LINE.replace('XPBtt', 'p21'))
    expect(typeof p.recent[19].delta).toBe('number')
    expect(parseProgress({ recent: [{ id: 'a', won: true, delta: 8 }, { id: 3 }, 'x'] }).recent).toEqual([{ id: 'a', won: true, delta: 8, line: undefined }])
  })

  it('says how much XP the puzzle earned', () => {
    const p = loadProgress(memoryStorage())
    expect(recordRated(startRated({ ...p, rating: 1400 }, LINE), true).current?.xp).toBe(15)
    expect(recordRated(startRated(p, LINE), false).current?.xp).toBe(2)
  })

  it('unrated: the puzzle counts, the rating stays', () => {
    const p = loadProgress(memoryStorage())
    const off = recordRated(startRated({ ...p, prefs: { ...p.prefs, rated: false } }, LINE), true)
    expect(off).toMatchObject({ rating: 1500, played: 1, solved: 1, streak: 1 })
    expect(off.current?.delta).toBeUndefined()
  })

  it('failed puzzle is only counted once', () => {
    const failed = recordRated(startRated(loadProgress(memoryStorage()), LINE), false)
    expect(failed).toMatchObject({ rating: 1470, played: 1, solved: 0, current: { line: LINE, result: 'failed', delta: -30 } })
    expect(recordRated(failed, true)).toEqual(failed)
  })

  it('a fail resets the streak', () => {
    let p = loadProgress(memoryStorage())
    p = recordRated(startRated(p, LINE), true)
    p = recordRated(startRated(p, LINE.replace('XPBtt', 'other')), true)
    expect(p.streak).toBe(2)
    p = recordRated(startRated(p, LINE.replace('XPBtt', 'third')), false)
    expect(p.streak).toBe(0)
  })

  it(`remembers the last ${SEEN_LIMIT} puzzles seen`, () => {
    let p = loadProgress(memoryStorage())
    for (let i = 0; i < SEEN_LIMIT + 5; i++) p = startRated(p, LINE.replace('XPBtt', `p${i}`))
    expect(p.seen).toHaveLength(SEEN_LIMIT)
    expect(p.seen.at(-1)).toBe(`p${SEEN_LIMIT + 4}`)
  })
})

describe('streaks', () => {
  const fresh = () => loadProgress(memoryStorage())

  it('counts days in a row you opened Rookahead, apart from the puzzle streak', () => {
    let p = recordVisit(recordVisit(recordVisit(fresh(), 10), 10), 11)
    expect(p.visits).toMatchObject({ last: 11, count: 2, best: 2, recent: [10, 11] })
    expect(p.days).toBeUndefined()
    expect([visitStreak(p, 11), visitStreak(p, 12), visitStreak(p, 13)]).toEqual([2, 2, 0])
    p = recordVisit(p, 14)
    expect(p.visits).toMatchObject({ last: 14, count: 1, best: 2 })
  })

  it('keeps every day of the visits, the current run from before they were all kept too', () => {
    let p = parseProgress({ visits: { last: 40, count: 20, best: 25, recent: [39, 40] } })
    p = recordVisit(p, 60)
    expect(p.visits).toMatchObject({ last: 60, count: 1, best: 25 })
    expect(p.visits?.recent).toHaveLength(21)
    expect([20, 21, 40, 41, 60].map((d) => visitedDays(p.visits).has(d))).toEqual([false, true, true, false, true])
  })

  it('takes in earlier days, joining them to the run', () => {
    const p = recordVisit(recordVisit(fresh(), 10), 11)
    expect(addVisits(p, [10, 11])).toBe(p)
    expect(addVisits(p, [9, 8, 5]).visits).toEqual({ last: 11, count: 4, best: 4, recent: [5, 8, 9, 10, 11] })
    expect(addVisits(fresh(), []).visits).toBeUndefined()
  })

  it('notes a visit once a day, and keeps it through a save and load', () => {
    const storage = memoryStorage()
    noteVisit(20, storage)
    noteVisit(20, storage)
    noteVisit(21, storage)
    expect(loadProgress(storage).visits).toMatchObject({ last: 21, count: 2 })
  })

  it('counts days in a row with a solve', () => {
    let p = recordDay(fresh(), 10)
    expect(p.days).toMatchObject({ last: 10, count: 1, best: 1 })
    p = recordDay(p, 10)
    expect(p.days).toMatchObject({ last: 10, count: 1, best: 1 })
    p = recordDay(recordDay(p, 11), 12)
    expect(p.days).toMatchObject({ last: 12, count: 3, best: 3 })
    p = recordDay(p, 15)
    expect(p.days).toMatchObject({ last: 15, count: 1, best: 3 })
  })

  it('remembers the last fortnight of days with a solve', () => {
    let p = fresh()
    for (const day of [1, 2, 5, 9, 16]) p = recordDay(p, day)
    expect(p.days?.recent).toEqual([5, 9, 16])
    expect([3, 5, 9, 15, 16].map((d) => solvedOn(p, d))).toEqual([false, true, true, false, true])
    expect(solvedOn(fresh(), 16)).toBe(false)
  })

  it('knows the days of the current run without the list (saved before it was kept)', () => {
    const p = parseProgress({ days: { last: 20, count: 3, best: 3 } })
    expect([17, 18, 19, 20, 21].map((d) => solvedOn(p, d))).toEqual([false, true, true, true, false])
  })

  it('counts mistake puzzles solved today, starting again each day', () => {
    let p = recordMistakeSolved(fresh(), 'm1', 30)
    p = recordMistakeSolved(p, 'm2', 30)
    expect(p.today).toEqual({ day: 30, mistakes: 2 })
    expect(p.mistakesSolved).toEqual(['m1', 'm2'])
    expect(p.days?.last).toBe(30)
    p = recordMistakeSolved(p, 'm3', 31)
    expect(p.today).toEqual({ day: 31, mistakes: 1 })
  })

  it('clears a type of mistake from the games you have, and brings it back', () => {
    let p = clearMistakes(fresh(), 'positional', ['g1', 'g2', 'g1'], 100)
    expect(p.mistakesCleared).toEqual({ positional: { at: 100, games: ['g1', 'g2'] } })
    p = clearMistakes(p, 'gavePiece', ['g1'], 200)
    p = restoreMistakes(p, 'positional', 300)
    expect(p.mistakesCleared).toEqual({ positional: { at: 300, games: [] }, gavePiece: { at: 200, games: ['g1'] } })
  })

  it('reads back what you cleared, without anything malformed', () => {
    const storage = memoryStorage()
    saveProgress(clearMistakes(fresh(), 'positional', ['g1'], 100), storage)
    expect(loadProgress(storage).mistakesCleared).toEqual({ positional: { at: 100, games: ['g1'] } })
    expect(parseProgress({ mistakesCleared: { positional: { at: 'x', games: ['g1'] }, gavePiece: { at: 5, games: ['g1', 7] }, intoMate: null } }).mistakesCleared).toEqual({ gavePiece: { at: 5, games: ['g1'] } })
    expect(parseProgress({ mistakesCleared: [] }).mistakesCleared).toBeUndefined()
  })

  it('reads back what it saves', () => {
    const storage = memoryStorage()
    saveProgress(recordMistakeSolved(fresh(), 'm1', 30), storage)
    const p = loadProgress(storage)
    expect(p.today).toEqual({ day: 30, mistakes: 1 })
    expect(p.days).toEqual({ last: 30, count: 1, best: 1, recent: [30] })
  })

  it('shows a day streak until a whole day is missed', () => {
    const p = recordDay(recordDay(fresh(), 10), 11)
    expect(dayStreak(p, 11)).toBe(2)
    expect(dayStreak(p, 12)).toBe(2)
    expect(dayStreak(p, 13)).toBe(0)
    expect(dayStreak(fresh(), 13)).toBe(0)
  })

  it('a rated solve counts for the day and the best run', () => {
    const p = recordRated(startRated(fresh(), LINE), true, 20)
    expect(p.days?.last).toBe(20)
    expect(p.bestStreak).toBe(1)
    expect(recordRated(startRated(fresh(), LINE), false, 20).days).toBeUndefined()
  })

  it('keeps the best sprint per mode', () => {
    let r = recordSprint(fresh(), '3min', 12, 5)
    expect(r.newBest).toBe(true)
    expect(r.progress.sprintBest['3min']).toBe(12)
    expect(r.progress.days?.last).toBe(5)
    r = recordSprint(r.progress, '3min', 9, 5)
    expect(r.newBest).toBe(false)
    expect(r.progress.sprintBest['3min']).toBe(12)
    expect(recordSprint(fresh(), 'survival', 0, 5)).toMatchObject({ newBest: false, progress: { days: undefined } })
  })

  it('reads prefs with defaults', () => {
    const s = memoryStorage()
    expect(loadProgress(s).prefs).toEqual({ autoNext: false, difficulty: 'normal', rated: true, coachHint: true, animations: true })
    s.setItem('rookahead.puzzles.v1', JSON.stringify({ prefs: { autoNext: true, difficulty: 'bogus', coachHint: false } }))
    expect(loadProgress(s).prefs).toEqual({ autoNext: true, difficulty: 'normal', rated: true, coachHint: false, animations: true })
  })

  it('counts the daily puzzle\'s hearts and keeps its result once', () => {
    let p = parseProgress({})
    for (let i = 0; i < 7; i++) p = dailyMiss(p, 10)
    expect(p.dailyLog).toEqual({ 10: { misses: 5 } })
    p = dailyDone(p, 10, 'solved', 10)
    expect(p.dailyLog?.[10]).toEqual({ misses: 5, result: 'solved', onDay: true })
    expect(p.daily).toEqual({ day: 10, result: 'solved' })
    // Over: no more hearts go, and it doesn't count again.
    expect(dailyMiss(p, 10)).toBe(p)
    expect(dailyDone(p, 10, 'seen', 10)).toBe(p)
    // An earlier day, done today: in the log, not today's goal.
    const late = dailyDone(p, 7, 'seen', 10)
    expect(late.dailyLog?.[7]).toEqual({ misses: 0, result: 'seen', onDay: false })
    expect(late.daily).toEqual({ day: 10, result: 'solved' })
  })

  it('reads the daily log, and today\'s daily from before it', () => {
    expect(parseProgress({ dailyLog: { 3: { misses: 9, result: 'solved', onDay: true }, x: { misses: 1 }, 4: null } }).dailyLog).toEqual({ 3: { misses: 5, result: 'solved', onDay: true } })
    expect(parseProgress({ daily: { day: 5, result: 'solved' } }).dailyLog).toEqual({ 5: { misses: 0, result: 'solved', onDay: true } })
    expect(parseProgress({ daily: { day: 5, result: 'failed' } }).dailyLog).toEqual({ 5: { misses: 1 } })
    expect(parseProgress({}).dailyLog).toBeUndefined()
  })

  it('tallies rated puzzles by the themes the themes page lists', () => {
    const s = memoryStorage()
    const p = recordRated(startRated(loadProgress(s), LINE), true)
    expect(p.themes).toEqual({ mate: { solved: 1, played: 1 }, mateIn2: { solved: 1, played: 1 } })
    const q = recordRated(startRated(p, LINE.replace('XPBtt', 'other')), false)
    expect(q.themes?.mateIn2).toEqual({ solved: 1, played: 2 })
    // Themes the page doesn't list aren't kept.
    expect(tallyThemes(undefined, ['nope', 'fork'], true)).toEqual({ fork: { solved: 1, played: 1 } })
  })

  it('starts the theme tally from the last rated results, once', () => {
    const recent = [
      { id: 'a', won: true, line: LINE },
      { id: 'b', won: false, line: LINE.replace('XPBtt', 'b') },
      { id: 'c', won: true },
    ]
    expect(parseProgress({ recent }).themes?.mate).toEqual({ solved: 1, played: 2 })
    expect(parseProgress({ recent, themes: {} }).themes).toEqual({})
    expect(parseProgress({ themes: { fork: { solved: 9, played: 3 }, nope: { solved: 1, played: 1 }, pin: { played: 0 } } }).themes).toEqual({ fork: { solved: 3, played: 3 } })
  })
})
