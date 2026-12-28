// Puzzle progress on this device: the rating, counts, puzzles seen, today's daily and solved mistakes.
import type { OpeningProgress } from './courses'
import type { MistakeType } from './mistakeTypes'
import { DIFFICULTY, localDayNumber, newRating, parsePuzzleLine, SPRINT_MODES, type Difficulty, type SprintMode } from './puzzles'
import { XP, xpFromHistory } from './puzzlePath'
import { THEME_KEYS } from './puzzleThemes'
import { markChanged, STORE_KEYS } from './syncBus'

/** A run of days in a row: the last day, how long, the longest, and the last fortnight's days (every day, for visits). */
export interface DayRun {
  last: number
  count: number
  best: number
  recent?: number[]
}

export interface PuzzleProgress {
  rating: number
  played: number
  solved: number
  /** Rated puzzles solved in a row. */
  streak: number
  /** The longest run of rated puzzles solved in a row. */
  bestStreak: number
  /** Days (UTC day numbers) in a row with at least one puzzle solved, in any mode; `recent` lists the last
   * fortnight's days with a solve, oldest first, for Home's week of dots. */
  days?: DayRun
  /** Days in a row you opened Rookahead (local day numbers, like `days`): Home's streak counter. Kept here so it
   * syncs with the rest of your progress. */
  visits?: DayRun
  /** Mistake puzzles solved today, for Home's plan. */
  today?: { day: number; mistakes: number }
  /** Best Puzzle Sprint score per mode. */
  sprintBest: Partial<Record<SprintMode, number>>
  /** `rated` off: puzzles still count, but your rating stays where it is. `coachHint` off: the coach doesn't say what
   * there is to win (Rated, Daily and Sprint). `animations` off: no piece animation as a puzzle is solved (Rated and
   * Daily). */
  prefs: { autoNext: boolean; difficulty: Difficulty; rated: boolean; coachHint: boolean; animations: boolean }
  /** Ids of recent rated puzzles, oldest first, so they don't come round again soon. */
  seen: string[]
  /** How much the last rated puzzle moved your rating (the Puzzles front's rated tile); missing until one has. */
  lastChange?: number
  /** The rated puzzle on the board, so a refresh shows it again; `result` once it has counted. */
  current?: { line: string; result?: 'solved' | 'failed'; delta?: number; xp?: number }
  /** Today's daily puzzle, once done (Home's goal): solved, or the solution seen. */
  daily?: { day: number; result: 'solved' | 'failed' }
  /** Every daily puzzle you've tried, by its day (UTC day numbers, like `dayNumber`): the calendar. */
  dailyLog?: Record<number, DailyEntry>
  /** Mistake puzzle ids solved: they leave the queue. */
  mistakesSolved: string[]
  /** Types of mistake you cleared from Fix your mistakes. */
  mistakesCleared?: ClearedMistakes
  /** XP from rated puzzles on this device (puzzlePath.ts): a guest's level. An account's is in the database (lib/myXp.ts). */
  xp: number
  /** The last rated puzzles' results, oldest first (Rated's last ten): solved or not, and how far the rating moved. */
  recent: RatedResult[]
  /** Rated puzzles (Rated and theme puzzles alike) by theme: how many of each you played and solved (Your themes). */
  themes?: Record<string, ThemeTally>
  /** The puzzles you finished, oldest first, up to HISTORY_LIMIT: Puzzle history and the Dashboard. */
  history?: HistoryEntry[]
  /** A line per local day (its number) you finished rated puzzles on, kept for good: the history lets its oldest go. */
  byDay?: Record<number, PuzzleDay>
  /** The opening lines you've played, and the ones you know (lib/courses.ts). Kept here so they sync with the rest. */
  openings?: OpeningProgress
}

/**
 * For each type of mistake you cleared: the games it's cleared from (their keys: a game reviewed later still brings its
 * own, and one graded again under new rules stays cleared) and when (ms). Brought back: no games.
 */
export type ClearedMistakes = Partial<Record<MistakeType, { at: number; games: string[] }>>

/** A day's rated puzzles: your rating after the last, how many you tried, and how many you solved. */
export type PuzzleDay = [rating: number, tried: number, solved: number]

/**
 * A finished puzzle: the puzzle itself (its line), solved or not, when (ms; missing on the last results from before the
 * history was kept), rated (Rated and themes) or the daily puzzle, and a rated one's rating after it.
 */
export interface HistoryEntry {
  line: string
  won: boolean
  at?: number
  kind: 'rated' | 'daily'
  rating?: number
}

/** How many finished puzzles the history keeps. */
export const HISTORY_LIMIT = 300

const logHistory = (history: HistoryEntry[] | undefined, entry: HistoryEntry) => [...(history ?? []), entry].slice(-HISTORY_LIMIT)

const addToDay = (byDay: PuzzleProgress['byDay'], day: number, rating: number, won: boolean): Record<number, PuzzleDay> => {
  const [, tried, solved] = byDay?.[day] ?? [0, 0, 0]
  return { ...byDay, [day]: [Math.round(rating), tried + 1, solved + (won ? 1 : 0)] }
}

/** The days from stored JSON; from before they were kept, the ones the history still has. */
function parseByDay(v: unknown, history: HistoryEntry[] | undefined): PuzzleProgress['byDay'] {
  if (v && typeof v === 'object' && !Array.isArray(v))
    return Object.fromEntries(Object.entries(v).filter(([day, d]) => /^\d+$/.test(day) && Array.isArray(d) && d.length === 3 && d.every((n) => typeof n === 'number' && Number.isFinite(n)))) as Record<number, PuzzleDay>
  let out: PuzzleProgress['byDay']
  for (const e of history ?? []) if (e.kind === 'rated' && e.at != null && e.rating != null) out = addToDay(out, localDayNumber(new Date(e.at)), e.rating, e.won)
  return out
}

/** The history from stored JSON; from before it was kept, the last rated results that have their puzzle. */
function parseHistory(v: unknown, recent: RatedResult[]): HistoryEntry[] | undefined {
  if (Array.isArray(v)) {
    const out = (v as Partial<HistoryEntry>[]).flatMap((e) =>
      e && typeof e.line === 'string' && typeof e.won === 'boolean'
        ? [{ line: e.line, won: e.won, kind: e.kind === 'daily' ? ('daily' as const) : ('rated' as const), ...(typeof e.at === 'number' ? { at: e.at } : {}), ...(typeof e.rating === 'number' ? { rating: e.rating } : {}) }]
        : [],
    )
    return out.slice(-HISTORY_LIMIT)
  }
  const old = recent.flatMap((r) => (r.line ? [{ line: r.line, won: r.won, kind: 'rated' as const }] : []))
  return old.length ? old : undefined
}

export interface ThemeTally {
  solved: number
  played: number
}

/** A rated puzzle's result, added to each of its themes the themes page lists. */
export function tallyThemes(tally: Record<string, ThemeTally> | undefined, themes: string[], won: boolean): Record<string, ThemeTally> {
  const next = { ...tally }
  for (const t of themes) {
    if (!THEME_KEYS.has(t)) continue
    const was = next[t] ?? { solved: 0, played: 0 }
    next[t] = { solved: was.solved + (won ? 1 : 0), played: was.played + 1 }
  }
  return next
}

/** The tally from stored JSON; from before it was kept, the last rated results' themes. */
function parseThemes(v: unknown, recent: RatedResult[]): Record<string, ThemeTally> | undefined {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const out: Record<string, ThemeTally> = {}
    for (const [key, e] of Object.entries(v as Record<string, Partial<ThemeTally> | null>)) {
      if (!THEME_KEYS.has(key) || !e || typeof e !== 'object') continue
      const played = count(e.played)
      if (played > 0) out[key] = { played, solved: Math.min(played, count(e.solved)) }
    }
    return out
  }
  let seeded: Record<string, ThemeTally> | undefined
  for (const r of recent) {
    const puzzle = r.line ? parsePuzzleLine(r.line) : null
    if (puzzle) seeded = tallyThemes(seeded, puzzle.themes, r.won)
  }
  return seeded
}

/**
 * One day's daily puzzle: the hearts it has cost so far (a wrong move or a hint, `DAILY_HEARTS` in all), and once it's
 * over, how: solved, or the solution seen. `onDay`: it was over on its own day (a flame on the calendar, not a tick).
 */
export interface DailyEntry {
  misses: number
  result?: 'solved' | 'seen'
  onDay?: boolean
}

/** The daily puzzle's hearts. */
export const DAILY_HEARTS = 5

export interface RatedResult {
  id: string
  won: boolean
  delta?: number
  /** The puzzle itself, so it can be played again (missing on results from before it was kept). */
  line?: string
}

/** How many results `recent` keeps. */
export const RECENT_RESULTS = 20

const KEY = STORE_KEYS.puzzles
export const SEEN_LIMIT = 3000
const defaultStorage = (): Storage | undefined => (typeof localStorage === 'undefined' ? undefined : localStorage)
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [])
const count = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)

export function loadProgress(storage = defaultStorage()): PuzzleProgress {
  let parsed: unknown
  try {
    parsed = JSON.parse(storage?.getItem(KEY) ?? '{}')
  } catch {
    // Unreadable: start over.
  }
  return parseProgress(parsed)
}

const parseRun = (v: unknown): DayRun | undefined => {
  const run = v as Partial<DayRun> | null | undefined
  return run && typeof run.last === 'number' && typeof run.count === 'number'
    ? { last: run.last, count: run.count, best: count(run.best, run.count), recent: Array.isArray(run.recent) ? run.recent.filter((d) => typeof d === 'number') : undefined }
    : undefined
}

const parseDailyLog = (v: unknown, daily: PuzzleProgress['daily']): PuzzleProgress['dailyLog'] => {
  const log: Record<number, DailyEntry> = {}
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    for (const [key, e] of Object.entries(v as Record<string, Partial<DailyEntry> | null>)) {
      const day = Number(key)
      if (!Number.isInteger(day) || !e || typeof e !== 'object') continue
      log[day] = { misses: Math.min(DAILY_HEARTS, count(e.misses)), ...(e.result === 'solved' || e.result === 'seen' ? { result: e.result, onDay: e.onDay === true } : {}) }
    }
  }
  // From before the log: today's daily, solved cleanly or with a slip.
  if (daily && !log[daily.day]) log[daily.day] = daily.result === 'solved' ? { misses: 0, result: 'solved', onDay: true } : { misses: 1 }
  return Object.keys(log).length ? log : undefined
}

function parseOpenings(raw: unknown): OpeningProgress | undefined {
  const kept = Object.entries((raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>).filter((e): e is [string, 1 | 2] => e[1] === 1 || e[1] === 2)
  return kept.length ? Object.fromEntries(kept) : undefined
}

function parseCleared(raw: unknown): PuzzleProgress['mistakesCleared'] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const kept = Object.entries(raw as Record<string, { at?: unknown; games?: unknown } | null>).flatMap(([type, c]) => (typeof c?.at === 'number' ? [[type, { at: c.at, games: strings(c.games) }]] : []))
  return kept.length ? (Object.fromEntries(kept) as ClearedMistakes) : undefined
}

/** Progress from stored JSON, with anything missing or malformed set to its default. */
export function parseProgress(parsed: unknown): PuzzleProgress {
  const raw = (parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}) as Record<string, unknown>
  const current = raw.current as PuzzleProgress['current']
  const daily = raw.daily as PuzzleProgress['daily']
  const today = raw.today as PuzzleProgress['today']
  const prefs = (raw.prefs ?? {}) as Partial<PuzzleProgress['prefs']>
  const sprintBest = (raw.sprintBest ?? {}) as Record<string, unknown>
  const recent: RatedResult[] = Array.isArray(raw.recent)
    ? (raw.recent as Partial<RatedResult>[])
        .filter((r) => r && typeof r.id === 'string' && typeof r.won === 'boolean')
        .map((r) => ({ id: r.id!, won: r.won!, delta: typeof r.delta === 'number' ? r.delta : undefined, line: typeof r.line === 'string' ? r.line : undefined }))
        .slice(-RECENT_RESULTS)
    : []
  const history = parseHistory(raw.history, recent)
  return {
    rating: count(raw.rating, 1500),
    played: count(raw.played),
    solved: count(raw.solved),
    streak: count(raw.streak),
    bestStreak: count(raw.bestStreak),
    days: parseRun(raw.days),
    visits: parseRun(raw.visits),
    sprintBest: Object.fromEntries(Object.keys(SPRINT_MODES).flatMap((m) => (typeof sprintBest[m] === 'number' ? [[m, sprintBest[m]]] : []))),
    prefs: { autoNext: prefs.autoNext === true, difficulty: prefs.difficulty && prefs.difficulty in DIFFICULTY ? prefs.difficulty : 'normal', rated: prefs.rated !== false, coachHint: prefs.coachHint !== false, animations: prefs.animations !== false },
    seen: strings(raw.seen),
    current: current && typeof current.line === 'string' ? current : undefined,
    lastChange: typeof raw.lastChange === 'number' ? raw.lastChange : undefined,
    daily: daily && typeof daily.day === 'number' ? daily : undefined,
    dailyLog: parseDailyLog(raw.dailyLog, daily && typeof daily.day === 'number' ? daily : undefined),
    mistakesSolved: strings(raw.mistakesSolved),
    mistakesCleared: parseCleared(raw.mistakesCleared),
    today: today && typeof today.day === 'number' ? { day: today.day, mistakes: count(today.mistakes) } : undefined,
    // Progress from before XP starts from what you'd done.
    xp: count(raw.xp, xpFromHistory(count(raw.solved), count(raw.played))),
    recent,
    themes: parseThemes(raw.themes, recent),
    history,
    byDay: parseByDay(raw.byDay, history),
    openings: parseOpenings(raw.openings),
  }
}

export function saveProgress(progress: PuzzleProgress, storage = defaultStorage()): void {
  try {
    storage?.setItem(KEY, JSON.stringify(progress))
    markChanged('puzzles', storage)
  } catch {
    // Storage full or unavailable: progress just isn't remembered.
  }
}

/** A new rated puzzle goes on the board. */
export function startRated(progress: PuzzleProgress, line: string): PuzzleProgress {
  const id = line.split(' ')[0]
  return { ...progress, current: { line }, seen: [...progress.seen.filter((s) => s !== id), id].slice(-SEEN_LIMIT) }
}

const RECENT_DAYS = 14

/** A run with `day` in it: one more if it follows the last day, a new run of one after a gap. */
function stepRun(d: DayRun | undefined, day: number): DayRun {
  if (d?.last === day) return d
  const count = d && d.last === day - 1 ? d.count + 1 : 1
  const recent = [...(d?.recent ?? []), day].filter((x) => x > day - RECENT_DAYS)
  return { last: day, count, best: Math.max(count, d?.best ?? 0), recent }
}

/** A puzzle was solved on `day` (a local day): the puzzle streak goes on (or starts again). */
export function recordDay(progress: PuzzleProgress, day: number): PuzzleProgress {
  return progress.days?.last === day ? progress : { ...progress, days: stepRun(progress.days, day) }
}

/** Every day known to have been a visit: the ones listed, and the current run's (from before they were all listed). */
export function visitedDays(visits: DayRun | undefined): Set<number> {
  const days = new Set(visits?.recent)
  if (visits) for (let d = visits.last; d > visits.last - visits.count; d--) days.add(d)
  return days
}

/** The visits these days make: the run up to the last of them, and the longest. */
export function runOfVisits(days: Set<number>, best = 0): DayRun | undefined {
  if (!days.size) return undefined
  const recent = [...days].sort((a, b) => a - b)
  let count = 0
  recent.forEach((d) => {
    count = days.has(d - 1) ? count + 1 : 1
    best = Math.max(best, count)
  })
  return { last: recent[recent.length - 1], count, best, recent }
}

/** Rookahead was opened on these days (local days): the ones not known yet join the rest. */
export function addVisits(progress: PuzzleProgress, added: number[]): PuzzleProgress {
  const days = visitedDays(progress.visits)
  const known = days.size
  added.forEach((d) => days.add(d))
  return days.size === known ? progress : { ...progress, visits: runOfVisits(days, progress.visits?.best) }
}

/** Rookahead was opened on `day` (a local day): the visit streak goes on (or starts again). */
export const recordVisit = (progress: PuzzleProgress, day: number): PuzzleProgress => (progress.visits?.last === day ? progress : addVisits(progress, [day]))

/** Notes today's visit in the stored progress, once a day (on opening, and on coming back to the tab). */
export function noteVisit(day = localDayNumber(new Date()), storage = defaultStorage()): void {
  const progress = loadProgress(storage)
  const next = recordVisit(progress, day)
  if (next !== progress) saveProgress(next, storage)
}

/** Days in a row you've opened Rookahead, up to today (0 once a day has been missed). */
export function visitStreak(progress: PuzzleProgress, today: number): number {
  const d = progress.visits
  return d && d.last >= today - 1 ? d.count : 0
}

/** A mistake puzzle solved on `day`: it leaves the queue, counts for today's plan and keeps the streak. */
export function recordMistakeSolved(progress: PuzzleProgress, id: string, day: number): PuzzleProgress {
  const mistakes = (progress.today?.day === day ? progress.today.mistakes : 0) + 1
  return recordDay({ ...progress, mistakesSolved: [...progress.mistakesSolved.filter((x) => x !== id), id], today: { day, mistakes } }, day)
}

/** A type of mistake is cleared from these games. */
export const clearMistakes = (progress: PuzzleProgress, type: MistakeType, games: string[], at: number): PuzzleProgress => ({
  ...progress,
  mistakesCleared: { ...progress.mistakesCleared, [type]: { at, games: [...new Set(games)] } },
})

/** A cleared type comes back. */
export const restoreMistakes = (progress: PuzzleProgress, type: MistakeType, at: number) => clearMistakes(progress, type, [], at)

/** Whether a puzzle was solved on `day`: inside the current run, or among the fortnight's days. */
export function solvedOn(progress: PuzzleProgress, day: number): boolean {
  const d = progress.days
  return !!d && ((day <= d.last && day > d.last - d.count) || !!d.recent?.includes(day))
}

/** A wrong move or a hint on `day`'s daily puzzle: one heart gone (none once it's over, or they're all gone). */
export function dailyMiss(progress: PuzzleProgress, day: number): PuzzleProgress {
  const e = progress.dailyLog?.[day] ?? { misses: 0 }
  if (e.result || e.misses >= DAILY_HEARTS) return progress
  return { ...progress, dailyLog: { ...progress.dailyLog, [day]: { ...e, misses: e.misses + 1 } } }
}

/**
 * `day`'s daily puzzle is over, on `today` (both UTC day numbers): solved, or the solution seen. It counts once; on its
 * own day it's also Home's goal for today.
 */
export function dailyDone(progress: PuzzleProgress, day: number, result: 'solved' | 'seen', today: number, line?: string, at = Date.now()): PuzzleProgress {
  const e = progress.dailyLog?.[day] ?? { misses: 0 }
  if (e.result) return progress
  const onDay = day === today
  return {
    ...progress,
    dailyLog: { ...progress.dailyLog, [day]: { ...e, result, onDay } },
    daily: onDay ? { day, result: result === 'solved' ? 'solved' : 'failed' } : progress.daily,
    // In the history as Daily's own card has it: solved, even after a slip; the solution seen, missed.
    history: line ? logHistory(progress.history, { line, won: result === 'solved', at, kind: 'daily' }) : progress.history,
  }
}

/** The puzzle streak as of `today` (a local day): still alive until a whole day goes by without a solve. */
export function dayStreak(progress: PuzzleProgress, today: number): number {
  const d = progress.days
  return d && d.last >= today - 1 ? d.count : 0
}

/** A finished sprint: keeps the best score per mode; any solve counts for the puzzle streak. */
export function recordSprint(progress: PuzzleProgress, mode: SprintMode, score: number, day = localDayNumber(new Date()), forBest = true): { progress: PuzzleProgress; newBest: boolean } {
  const newBest = forBest && score > (progress.sprintBest[mode] ?? 0)
  let next = newBest ? { ...progress, sprintBest: { ...progress.sprintBest, [mode]: score } } : progress
  if (score > 0) next = recordDay(next, day)
  return { progress: next, newBest }
}

/** The current rated puzzle's result: counts once (the first wrong move, or the solve). */
export function recordRated(progress: PuzzleProgress, won: boolean, day = localDayNumber(new Date()), at = Date.now()): PuzzleProgress {
  const current = progress.current
  const puzzle = current && parsePuzzleLine(current.line)
  if (!current || !puzzle || current.result) return progress
  // Unrated: the puzzle counts, the rating doesn't move.
  const rating = progress.prefs.rated ? newRating(progress.rating, puzzle.rating, won, progress.played) : progress.rating
  const streak = won ? progress.streak + 1 : 0
  const delta = progress.prefs.rated ? rating - progress.rating : undefined
  const xp = won ? XP.solve + (puzzle.rating > progress.rating ? XP.harder : 0) : XP.miss
  const next = {
    ...progress,
    rating,
    played: progress.played + 1,
    xp: progress.xp + xp,
    solved: progress.solved + (won ? 1 : 0),
    streak,
    bestStreak: Math.max(progress.bestStreak, streak),
    lastChange: progress.prefs.rated ? rating - progress.rating : progress.lastChange,
    current: { ...current, result: won ? ('solved' as const) : ('failed' as const), delta, xp },
    recent: [...progress.recent, { id: puzzle.id, won, delta, line: current.line }].slice(-RECENT_RESULTS),
    themes: tallyThemes(progress.themes, puzzle.themes, won),
    history: logHistory(progress.history, { line: current.line, won, at, kind: 'rated', rating }),
    byDay: addToDay(progress.byDay, day, rating, won),
  }
  return won ? recordDay(next, day) : next
}
