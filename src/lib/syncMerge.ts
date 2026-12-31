// Merging a store's copy on this device with the copy in the account, for when both have changed
// (or a guest signs in). Each merge is pure; `null` means that side has nothing yet.
import { mergeAdded, parseAdded } from './addedGames'
import { mergeBell, parseBell } from './bellStore'
import { GAMES_LIMIT, type PlayedGame } from './games'
import { HISTORY_LIMIT, parseProgress, runOfVisits, SEEN_LIMIT, visitedDays, type PuzzleDay, type PuzzleProgress } from './puzzleStore'
import { REVIEWS_LIMIT, type CachedReview } from './reviewCache'
import type { Settings } from './settings'

export type StoreKey = 'settings' | 'puzzles' | 'games' | 'reviews' | 'bell' | 'added'

/** Every game from both sides, newest first. */
export function mergeGames(local: PlayedGame[] | null, remote: PlayedGame[] | null): PlayedGame[] {
  const byId = new Map<string, PlayedGame>()
  for (const g of [...(remote ?? []), ...(local ?? [])]) byId.set(g.id, g)
  return [...byId.values()].sort((a, b) => b.endedAt - a.endedAt).slice(0, GAMES_LIMIT)
}

/** Every review from both sides; the newer one where both reviewed the same game. */
export function mergeReviews(local: Record<string, CachedReview> | null, remote: Record<string, CachedReview> | null): Record<string, CachedReview> {
  const all: Record<string, CachedReview> = { ...remote }
  for (const [key, entry] of Object.entries(local ?? {})) if (!all[key] || entry.at > all[key].at) all[key] = entry
  const keys = Object.keys(all).sort((a, b) => all[b].at - all[a].at)
  return Object.fromEntries(keys.slice(0, REVIEWS_LIMIT).map((k) => [k, all[k]]))
}

const isRecord = (v: unknown) => typeof v === 'object' && v !== null && !Array.isArray(v)
const union = (a: string[], b: string[]) => [...new Set([...a, ...b])]

function mergeDays(a: PuzzleProgress['days'], b: PuzzleProgress['days']): PuzzleProgress['days'] {
  if (!a || !b) return a ?? b
  const later = a.last > b.last || (a.last === b.last && a.count >= b.count) ? a : b
  const recent = [...new Set([...(a.recent ?? []), ...(b.recent ?? [])])].sort((x, y) => x - y)
  return { ...later, best: Math.max(a.best, b.best), recent: recent.length ? recent : undefined }
}

/** Every day either side was opened on, and the run they make together. */
function mergeVisits(a: PuzzleProgress['visits'], b: PuzzleProgress['visits']): PuzzleProgress['visits'] {
  if (!a || !b) return a ?? b
  return runOfVisits(new Set([...visitedDays(a), ...visitedDays(b)]), Math.max(a.best, b.best))
}

/** Today's count: the later day's, or on the same day the higher. */
function mergeToday(a: PuzzleProgress['today'], b: PuzzleProgress['today']): PuzzleProgress['today'] {
  if (!a || !b) return a ?? b
  if (a.day !== b.day) return a.day > b.day ? a : b
  return a.mistakes >= b.mistakes ? a : b
}

/** Each day's daily puzzle from both sides: one that's over beats one that isn't (the first to finish keeps it), and
 * otherwise the one with more slips. */
function mergeDailyLog(local: PuzzleProgress['dailyLog'], remote: PuzzleProgress['dailyLog']): PuzzleProgress['dailyLog'] {
  if (!local || !remote) return local ?? remote
  const log = { ...remote }
  for (const [key, e] of Object.entries(local)) {
    const r = log[Number(key)]
    if (!r || (e.result && !r.result) || (!e.result && !r.result && e.misses > r.misses)) log[Number(key)] = e
  }
  return log
}

/**
 * The rating line (rating, counts, current streak, prefs, the last ten) comes whole from the side with more
 * puzzles played; bests take the max, id lists are unioned, and the puzzle on the board stays local.
 */
export function mergePuzzles(local: PuzzleProgress, remote: PuzzleProgress): PuzzleProgress {
  const lead = local.played >= remote.played ? local : remote
  const sprintBest = { ...remote.sprintBest }
  for (const [mode, score] of Object.entries(local.sprintBest) as [keyof typeof sprintBest, number][]) sprintBest[mode] = Math.max(score, sprintBest[mode] ?? 0)
  const daily = !local.daily || !remote.daily ? (local.daily ?? remote.daily) : remote.daily.day > local.daily.day ? remote.daily : local.daily
  return {
    rating: lead.rating,
    played: lead.played,
    solved: lead.solved,
    streak: lead.streak,
    lastChange: lead.lastChange,
    prefs: lead.prefs,
    bestStreak: Math.max(local.bestStreak, remote.bestStreak),
    days: mergeDays(local.days, remote.days),
    visits: mergeVisits(local.visits, remote.visits),
    sprintBest,
    seen: union(remote.seen, local.seen).slice(-SEEN_LIMIT),
    current: local.current,
    daily,
    dailyLog: mergeDailyLog(local.dailyLog, remote.dailyLog),
    mistakesSolved: union(remote.mistakesSolved, local.mistakesSolved),
    // (The account's numbers stay; what only this device has comes after them.)
    mistakeIds: local.mistakeIds || remote.mistakeIds ? union(remote.mistakeIds ?? [], local.mistakeIds ?? []) : undefined,
    mistakesCleared: mergeCleared(local.mistakesCleared, remote.mistakesCleared),
    today: mergeToday(local.today, remote.today),
    // XP only grows: the larger side has the most of it.
    xp: Math.max(local.xp, remote.xp),
    // The last ten go with the rating line.
    recent: lead.recent,
    themes: mergeThemes(local.themes, remote.themes),
    history: mergeHistory(local.history, remote.history),
    byDay: mergeByDay(local.byDay, remote.byDay),
    openings: mergeOpenings(local.openings, remote.openings),
  }
}

/** Both sides' finished puzzles, each once, in the order they were finished (the ones with no time first). */
function mergeHistory(local: PuzzleProgress['history'], remote: PuzzleProgress['history']): PuzzleProgress['history'] {
  if (!local || !remote) return local ?? remote
  const byKey = new Map([...remote, ...local].map((e) => [`${e.at ?? ''}|${e.line}`, e]))
  return [...byKey.values()].sort((a, b) => (a.at ?? 0) - (b.at ?? 0)).slice(-HISTORY_LIMIT)
}

/** Every day either side has; one both have, from the side that did more puzzles on it. */
function mergeByDay(local: PuzzleProgress['byDay'], remote: PuzzleProgress['byDay']): PuzzleProgress['byDay'] {
  if (!local || !remote) return local ?? remote
  const out = { ...remote }
  for (const [day, d] of Object.entries(local) as unknown as [number, PuzzleDay][]) if (!out[day] || d[1] >= out[day][1]) out[day] = d
  return out
}

/** Each type of mistake as it was last cleared, or brought back. */
function mergeCleared(local: PuzzleProgress['mistakesCleared'], remote: PuzzleProgress['mistakesCleared']): PuzzleProgress['mistakesCleared'] {
  if (!local || !remote) return local ?? remote
  const out = { ...remote }
  for (const [type, c] of Object.entries(local) as [keyof typeof out, NonNullable<(typeof out)[keyof typeof out]>][]) if (c.at >= (out[type]?.at ?? 0)) out[type] = c
  return out
}

/** A line known on either side is known. */
function mergeOpenings(local: PuzzleProgress['openings'], remote: PuzzleProgress['openings']): PuzzleProgress['openings'] {
  if (!local || !remote) return local ?? remote
  const out = { ...remote }
  for (const [key, state] of Object.entries(local)) if (state > (out[key] ?? 0)) out[key] = state
  return out
}

/** Each theme's tally only grows: the side that has played it more. */
function mergeThemes(local: PuzzleProgress['themes'], remote: PuzzleProgress['themes']): PuzzleProgress['themes'] {
  if (!local || !remote) return local ?? remote
  const out = { ...remote }
  for (const [key, t] of Object.entries(local)) if (!out[key] || t.played > out[key].played) out[key] = t
  return out
}

/** The side changed more recently wins; the engine choice stays with the device. */
export function mergeSettings(local: Settings, remote: Settings, localAt: number, remoteAt: number): Settings {
  return { ...(localAt > remoteAt ? local : remote), engine: local.engine }
}

/** Merges one store's two copies, as stored (parsed JSON). `localAt`/`remoteAt`: when each last changed. */
export function mergeStore(key: StoreKey, local: unknown, remote: unknown, localAt: number, remoteAt: number): unknown {
  if (local == null) return remote
  if (remote == null) return local
  switch (key) {
    case 'games':
      return mergeGames(Array.isArray(local) ? local : null, Array.isArray(remote) ? remote : null)
    case 'reviews':
      return mergeReviews(isRecord(local) ? (local as Record<string, CachedReview>) : null, isRecord(remote) ? (remote as Record<string, CachedReview>) : null)
    case 'puzzles':
      return mergePuzzles(parseProgress(local), parseProgress(remote))
    case 'settings':
      return mergeSettings(local as Settings, remote as Settings, localAt, remoteAt)
    case 'bell':
      return mergeBell(parseBell(local), parseBell(remote))
    case 'added':
      return mergeAdded(parseAdded(local), parseAdded(remote))
  }
}
