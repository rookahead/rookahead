// The profile page's numbers: your games sorted into ratings the way each site rates them (one per speed: Blitz,
// Rapid…), each rating's line through your games, and how your games in it went.
import type { Color } from './evaluation'
import { ratingAfter } from './homeGames'
import type { GameSource, MyGame } from './myGames'

export type Speed = 'ultrabullet' | 'bullet' | 'blitz' | 'rapid' | 'classical' | 'daily'

export const SPEED_LABEL: Record<Speed, string> = {
  ultrabullet: 'UltraBullet',
  bullet: 'Bullet',
  blitz: 'Blitz',
  rapid: 'Rapid',
  classical: 'Classical',
  daily: 'Daily',
}

/** A PGN tag's value, or undefined when the game doesn't have it. */
const tag = (pgn: string, name: string) => new RegExp(`\\[${name} "([^"]*)"\\]`).exec(pgn)?.[1]

/**
 * The speed a site rates the game under, from its time control: both sites guess a game's length as the base time
 * plus 40 moves' increment, and cut it in different places. Correspondence and unlimited games are Daily. Games
 * played here aren't rated, so they have none.
 */
export function speedOf(game: MyGame): Speed | null {
  if (game.source === 'rookahead') return null
  const control = tag(game.pgn, 'TimeControl')
  if (!control || control === '-' || control.includes('/')) return 'daily'
  const [base, inc = '0'] = control.split('+')
  const length = Number(base) + 40 * Number(inc)
  if (!Number.isFinite(length)) return null
  if (game.source === 'chesscom') return length < 180 ? 'bullet' : length < 600 ? 'blitz' : 'rapid'
  if (length < 30) return 'ultrabullet'
  if (length < 180) return 'bullet'
  if (length < 480) return 'blitz'
  if (length < 1500) return 'rapid'
  return 'classical'
}

export interface RatingPoint {
  at: number
  rating: number
}

/** One rating of yours on a site, or your games against the computer here (which have no rating). */
export interface Perf {
  /** "lichess:blitz", "chesscom:rapid", "computer". */
  id: string
  source: GameSource
  label: string
  /** Newest first. */
  games: MyGame[]
  /** Every game you've played in it, when the site says: more than the ones kept here. */
  total?: number
  /** Your rating after your latest rated game in it. */
  rating: number | null
  /** Your rating after each rated game, oldest first. */
  points: RatingPoint[]
}

/** The ratings you have on `source`, most played first; for Rookahead, your games against the computer. */
export function perfsFor(games: MyGame[], source: GameSource): Perf[] {
  const mine = games.filter((g) => g.source === source)
  if (source === 'rookahead') return mine.length ? [{ id: 'computer', source, label: 'Cassie', games: mine, rating: null, points: [] }] : []
  const groups = new Map<Speed, MyGame[]>()
  for (const g of mine) {
    const speed = speedOf(g)
    if (speed) groups.set(speed, [...(groups.get(speed) ?? []), g])
  }
  return [...groups]
    .map(([speed, list]) => {
      const points = ratingPoints(list)
      return { id: `${source}:${speed}`, source, label: SPEED_LABEL[speed], games: list, rating: points.length ? points[points.length - 1].rating : null, points }
    })
    .sort((a, b) => b.games.length - a.games.length)
}

/** Your rating after each of these games that has one, oldest first. */
export function ratingPoints(games: MyGame[]): RatingPoint[] {
  return games.flatMap((g) => {
    const rating = ratingAfter(g)
    return rating == null ? [] : [{ at: g.endedAt, rating }]
  }).reverse()
}

export interface Results {
  games: number
  won: number
  drawn: number
  lost: number
}

function results(games: MyGame[]): Results {
  const r = { games: games.length, won: 0, drawn: 0, lost: 0 }
  for (const g of games) {
    if (g.result === 'win') r.won++
    else if (g.result === 'loss') r.lost++
    else r.drawn++
  }
  return r
}

export interface PerfStats {
  results: Record<'all' | Color, Results>
  /** Your highest rating among these games, and when. */
  highest: RatingPoint | null
  lowest: RatingPoint | null
  /** The highest-rated player you beat. */
  bestWin: { name: string; rating: number; at: number } | null
  winStreak: number
  lossStreak: number
  /** Your opponents' average rating: in all your games, and in the ones you won, drew and lost. */
  opponents: Record<'all' | MyGame['result'], number | null>
}

/** A speed's stats over every game you've played at it, as Lichess counts them (lichessRatings.ts). */
export interface PerfTotals {
  results: Results
  highest: RatingPoint | null
  lowest: RatingPoint | null
  bestWin: { name: string; rating: number; at: number } | null
  winStreak: number
  lossStreak: number
  opponent: number | null
}

const opponentOf = (g: MyGame) => (g.color === 'white' ? g.black : g.white)

function average(games: MyGame[]): number | null {
  const ratings = games.flatMap((g) => opponentOf(g).rating ?? [])
  return ratings.length ? Math.round(ratings.reduce((s, r) => s + r, 0) / ratings.length) : null
}

/** Longest run of games in a row with this result, oldest to newest. */
function longestRun(games: MyGame[], result: MyGame['result']): number {
  let best = 0
  let run = 0
  for (const g of games) {
    run = g.result === result ? run + 1 : 0
    best = Math.max(best, run)
  }
  return best
}

export function perfStats(perf: Perf): PerfStats {
  const { games, points } = perf
  let bestWin: PerfStats['bestWin'] = null
  for (const g of games) {
    const them = opponentOf(g)
    if (g.result === 'win' && them.rating != null && (!bestWin || them.rating > bestWin.rating)) bestWin = { name: them.name, rating: them.rating, at: g.endedAt }
  }
  const oldestFirst = [...games].reverse()
  return {
    results: { all: results(games), white: results(games.filter((g) => g.color === 'white')), black: results(games.filter((g) => g.color === 'black')) },
    highest: points.reduce<RatingPoint | null>((best, p) => (!best || p.rating > best.rating ? p : best), null),
    lowest: points.reduce<RatingPoint | null>((low, p) => (!low || p.rating < low.rating ? p : low), null),
    bestWin,
    winStreak: longestRun(oldestFirst, 'win'),
    lossStreak: longestRun(oldestFirst, 'loss'),
    opponents: {
      all: average(games),
      win: average(games.filter((g) => g.result === 'win')),
      draw: average(games.filter((g) => g.result === 'draw')),
      loss: average(games.filter((g) => g.result === 'loss')),
    },
  }
}

/**
 * Stats from the games here, with the ones Lichess counts over every game in their place. Highest and lowest take the
 * graph in too: Lichess leaves out a rating's first, unsettled days, which are on it.
 */
export function withTotals(stats: PerfStats, totals: PerfTotals | null): PerfStats {
  if (!totals) return stats
  const further = (a: RatingPoint | null, b: RatingPoint | null, way: 1 | -1) => (a && b ? ((b.rating - a.rating) * way > 0 ? b : a) : (a ?? b))
  return {
    results: { ...stats.results, all: totals.results },
    highest: further(totals.highest, stats.highest, 1),
    lowest: further(totals.lowest, stats.lowest, -1),
    bestWin: totals.bestWin ?? stats.bestWin,
    winStreak: Math.max(totals.winStreak, stats.winStreak),
    lossStreak: Math.max(totals.lossStreak, stats.lossStreak),
    opponents: { ...stats.opponents, all: totals.opponent ?? stats.opponents.all },
  }
}

export const DAY_MS = 86400000

/**
 * How far a rating moved since `since`: from where it stood then, or from its first game after when it doesn't go back
 * that far. Null with fewer than two ratings to go between.
 */
export function ratingChange(points: RatingPoint[], since = -Infinity): number | null {
  if (points.length < 2) return null
  const before = points.findLast((p) => p.at <= since)
  const from = before ?? points.find((p) => p.at > since)
  return from ? points[points.length - 1].rating - from.rating : null
}

export interface Activity {
  /** A column a week, Monday first, the last one this week's; days still to come are null. How many games and puzzles
   * that day, in four steps (0 none, 3 plenty). */
  weeks: (0 | 1 | 2 | 3 | null)[][]
  /** Days with at least one, and the longest run of them. */
  days: number
  best: number
}

/** The days you played a game or solved puzzles on, over the last `weeks` weeks. */
export function activity(times: number[], weeks = 12, now = new Date()): Activity {
  // Days by the calendar, not by 24 hours: a clock change makes one longer or shorter.
  const dayOf = (d: Date) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS)
  const today = dayOf(now)
  const first = today - ((now.getDay() + 6) % 7) - (weeks - 1) * 7
  const counts = new Map<number, number>()
  for (const t of times) {
    const day = dayOf(new Date(t))
    if (day >= first && day <= today) counts.set(day, (counts.get(day) ?? 0) + 1)
  }
  let best = 0
  let run = 0
  for (let d = first; d <= today; d++) {
    run = counts.has(d) ? run + 1 : 0
    best = Math.max(best, run)
  }
  const step = (n: number) => (n === 0 ? 0 : n < 3 ? 1 : n < 8 ? 2 : 3)
  return {
    weeks: Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, i) => (first + w * 7 + i > today ? null : step(counts.get(first + w * 7 + i) ?? 0)))),
    days: counts.size,
    best,
  }
}
