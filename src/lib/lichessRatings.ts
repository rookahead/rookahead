// Your ratings as Lichess has them: where each speed stands now, and where it stood on every day you played it. Your
// games alone can't say: only the latest thirty are kept, so a speed you haven't played in a while has none.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { lichessNow } from './lichessAuth'
import type { MyGame } from './myGames'
import { perfsFor, SPEED_LABEL, type Perf, type PerfTotals, type RatingPoint, type Speed } from './profile'

const API = 'https://lichess.org/api/user'
const KEY = 'rookahead.lichessRatings.v1'
const FRESH_MS = 5 * 60_000

/** Lichess's names for the speeds. */
const SPEEDS: Record<string, Speed> = { ultraBullet: 'ultrabullet', bullet: 'bullet', blitz: 'blitz', rapid: 'rapid', classical: 'classical', correspondence: 'daily' }

export interface LichessRatings {
  user: string
  at: number
  /** Games won, ever. */
  wins?: number
  speeds: Partial<Record<Speed, { rating: number; games: number; points: RatingPoint[] }>>
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** The two answers (the account, and its rating history) as one; a speed never played is left out. */
export function readRatings(user: string, account: unknown, history: unknown, at = Date.now()): LichessRatings {
  const perfs = ((account as { perfs?: Record<string, { games?: number; rating?: number }> } | null)?.perfs ?? {}) as Record<string, { games?: number; rating?: number }>
  const lines = new Map((Array.isArray(history) ? (history as { name: string; points: [number, number, number, number][] }[]) : []).map((e) => [String(e.name).toLowerCase(), e.points ?? []]))
  const speeds: LichessRatings['speeds'] = {}
  for (const [name, speed] of Object.entries(SPEEDS)) {
    const { games, rating } = perfs[name] ?? {}
    if (!games || typeof rating !== 'number') continue
    // A day's entry: the year, the month from 0, the day, and the rating it ended on.
    speeds[speed] = { rating, games, points: (lines.get(name.toLowerCase()) ?? []).map(([y, m, d, r]) => ({ at: Date.UTC(y, m, d, 12), rating: r })) }
  }
  const wins = (account as { count?: { win?: unknown } } | null)?.count?.win
  return { user, at, wins: typeof wins === 'number' ? wins : undefined, speeds }
}

/**
 * Your online ratings, from your games and from what Lichess says: a speed none of the kept games are in still has its
 * rating and line. Days before your oldest kept game come from Lichess; after it, every game has its own point.
 */
export function withLichess(perfs: Perf[], known: LichessRatings | null): Perf[] {
  if (!known) return perfs
  const oldest = Math.min(...perfs.flatMap((p) => p.games.map((g) => g.endedAt)))
  const before = Number.isFinite(oldest) ? new Date(oldest).setUTCHours(0, 0, 0, 0) : Infinity
  const out = new Map(perfs.map((p) => [p.id, p]))
  for (const [speed, { rating: now, games: total, points: days }] of Object.entries(known.speeds) as [Speed, NonNullable<LichessRatings['speeds'][Speed]>][]) {
    const id = `lichess:${speed}`
    const had = out.get(id) ?? { id, source: 'lichess' as const, label: SPEED_LABEL[speed], games: [], rating: null, points: [] }
    const points = had.points.length ? [...days.filter((p) => p.at < before), ...had.points] : days
    // A game finished since Lichess was asked knows better.
    const rating = had.rating != null && (had.games[0]?.endedAt ?? 0) > known.at ? had.rating : now
    out.set(id, { ...had, rating, points, total: Math.max(total, had.games.length) })
  }
  return [...out.values()].sort((a, b) => (b.total ?? b.games.length) - (a.total ?? a.games.length))
}

function load(): LichessRatings | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as LichessRatings | null
    return kept && typeof kept.user === 'string' && typeof kept.at === 'number' && kept.speeds ? kept : null
  } catch {
    return null
  }
}

let kept: LichessRatings | null | undefined
const now = () => (kept === undefined ? (kept = load()) : kept)
let asking: string | null = null
/** Whose ratings were asked for and have come, or couldn't: nothing more to wait for. */
let asked: string | null = null
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

async function get(path: string, token?: string, signal?: AbortSignal): Promise<unknown> {
  const url = `${API}/${path}`
  let res = await fetch(url, { signal, headers: token ? { Authorization: `Bearer ${token}` } : undefined })
  if (token && res.status === 401) res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`Lichess returned ${res.status}`)
  return res.json()
}

async function refresh(user: string) {
  if (asking === user) return
  asking = user
  const link = lichessNow()
  const token = link && same(link.username, user) ? link.token : undefined
  const name = encodeURIComponent(user)
  try {
    // Without its history (Lichess makes it only for someone signed in), a rating still has its number.
    const [account, history] = await Promise.all([get(name, token), get(`${name}/rating-history`, token).catch(() => null)])
    const next = readRatings(user, account, history)
    const old = now()
    if (old && same(old.user, user))
      for (const [speed, s] of Object.entries(next.speeds) as [Speed, { points: RatingPoint[] }][]) if (!s.points.length) s.points = old.speeds[speed]?.points ?? []
    if (asking !== user) return
    kept = next
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      // Storage full: asked for again next time.
    }
  } catch {
    // Offline or busy: the ones from before, or your games' own ratings.
  } finally {
    if (asking === user) {
      asking = null
      asked = user
      tell()
    }
  }
}

/** Anyone's, asked for now and not kept: what's kept is yours. Without someone signed in, Lichess's history is often empty (useTheirLine in Profile.tsx draws the games instead). */
export async function ratingsOf(user: string): Promise<LichessRatings> {
  const name = encodeURIComponent(user)
  const [account, history] = await Promise.all([get(name), get(`${name}/rating-history`, lichessNow()?.token).catch(() => null)])
  return readRatings(user, account, history)
}

/** Several players' ratings at the speed each plays most, by their username in small letters. */
export async function mainRatings(users: string[]): Promise<Record<string, { speed: Speed; rating: number }>> {
  const res = await fetch(`${API}s`, { method: 'POST', body: users.join(',') })
  if (!res.ok) throw new Error(`Lichess returned ${res.status}`)
  return Object.fromEntries(
    ((await res.json()) as { id: string }[]).flatMap((account) => {
      const [most] = (Object.entries(readRatings(account.id, account, null).speeds) as [Speed, { rating: number; games: number }][]).sort(([, a], [, b]) => b.games - a.games)
      return most ? [[account.id.toLowerCase(), { speed: most[0], rating: most[1].rating }]] : []
    }),
  )
}

/** Lichess's ratings for `user` (kept from last time, then asked for again), whether the first ones are on their way, and whether the count of wins has come, or won't. */
export function useLichessRatings(user: string, active = true): { known: LichessRatings | null; loading: boolean; counted: boolean } {
  const name = user.trim()
  const all = useSyncExternalStore(subscribe, now)
  const done = useSyncExternalStore(subscribe, () => asked)
  const known = all && name && same(all.user, name) ? all : null
  useEffect(() => {
    const have = now()
    // Ones kept from before wins were counted are asked for again.
    if (active && name && !(have && same(have.user, name) && have.wins != null && Date.now() - have.at < FRESH_MS)) void refresh(name)
  }, [name, active])
  return { known, loading: Boolean(name) && !known && done !== name, counted: !name || known?.wins != null || done === name }
}

/**
 * Your ratings, as the profile and Home show them: online play goes through Lichess, so your Lichess ratings (Lichess's
 * own numbers, then your games'); Chess.com's, from the games brought in, stand in only for someone with none of those.
 */
export function useYourRatings(games: MyGame[], lichessUser: string, active = true) {
  const { known, loading, counted } = useLichessRatings(lichessUser, active)
  const online = useMemo(() => withLichess(perfsFor(games, 'lichess'), known), [games, known])
  const chesscom = useMemo(() => perfsFor(games, 'chesscom'), [games])
  const here = useMemo(() => (online.some((p) => p.rating != null) ? online : [...online, ...chesscom]), [online, chesscom])
  return { online, here, loading, wins: known?.wins, counted }
}

const TOTALS_KEY = 'rookahead.lichessTotals.v1'
const TOTALS_FRESH_MS = 60_000
const TOTALS_TIMEOUT_MS = 15_000

interface KeptTotals {
  user: string
  speeds: Partial<Record<string, { at: number; totals: PerfTotals }>>
}

/** Lichess's all-time stats for one speed, or null when they aren't the shape expected. */
export function readTotals(answer: unknown): PerfTotals | null {
  type At = { int?: number; at?: string } | null | undefined
  const stat = (answer as { stat?: Record<string, unknown> } | null)?.stat as
    | {
        count?: { all?: number; win?: number; draw?: number; loss?: number; opAvg?: number }
        highest?: At
        lowest?: At
        bestWins?: { results?: { opRating?: number; opId?: { name?: string } | null; at?: string }[] }
        resultStreak?: Partial<Record<'win' | 'loss', { max?: { v?: number } }>>
      }
    | undefined
  const { all, win, draw, loss, opAvg } = stat?.count ?? {}
  if (!stat || !all || win == null || draw == null || loss == null) return null
  const point = (p: At): RatingPoint | null => (p?.int && p.at ? { at: Date.parse(p.at), rating: p.int } : null)
  const best = stat.bestWins?.results?.[0]
  return {
    results: { games: all, won: win, drawn: draw, lost: loss },
    highest: point(stat.highest),
    lowest: point(stat.lowest),
    bestWin: best?.opRating ? { name: best.opId?.name ?? '', rating: best.opRating, at: Date.parse(best.at ?? '') } : null,
    winStreak: stat.resultStreak?.win?.max?.v ?? 0,
    lossStreak: stat.resultStreak?.loss?.max?.v ?? 0,
    opponent: opAvg ? Math.round(opAvg) : null,
  }
}

function keptTotals(user: string): KeptTotals {
  try {
    const all = JSON.parse(localStorage.getItem(TOTALS_KEY) ?? 'null') as KeptTotals | null
    if (all?.speeds && same(all.user, user)) return all
  } catch {
    // Unreadable: asked for again.
  }
  return { user, speeds: {} }
}

/** Every game you've played at one speed, as Lichess counts them: the ones from last time at once, then asked for again. Null `speed` asks for none. `theirs`: someone else's, which aren't kept (what's kept is yours). */
export function useLichessTotals(user: string, speed: string | null, theirs = false): PerfTotals | null {
  const name = user.trim()
  const key = name && speed ? `${name.toLowerCase()}:${speed}` : null
  const [got, setGot] = useState<{ key: string; totals: PerfTotals } | null>(null)
  useEffect(() => {
    if (!key || !speed) return
    const had = keptTotals(name).speeds[speed]
    if (had) setGot({ key, totals: had.totals })
    if (had && Date.now() - had.at < TOTALS_FRESH_MS) return
    let live = true
    const link = lichessNow()
    const token = link && same(link.username, name) ? link.token : undefined
    const theirs = Object.entries(SPEEDS).find(([, ours]) => ours === speed)?.[0] ?? speed
    get(`${encodeURIComponent(name)}/perf/${theirs}`, token, AbortSignal.timeout(TOTALS_TIMEOUT_MS))
      .then((answer) => {
        const totals = readTotals(answer)
        if (!totals) return
        if (live) setGot({ key, totals })
        if (theirs) return
        const all = keptTotals(name)
        localStorage.setItem(TOTALS_KEY, JSON.stringify({ ...all, speeds: { ...all.speeds, [speed]: { at: Date.now(), totals } } }))
      })
      // Offline, busy or storage full: the ones from before, or your latest games' own.
      .catch(() => {})
    return () => {
      live = false
    }
  }, [key, name, speed, theirs])
  if (!key || !speed) return null
  return got?.key === key ? got.totals : (keptTotals(name).speeds[speed]?.totals ?? null)
}
