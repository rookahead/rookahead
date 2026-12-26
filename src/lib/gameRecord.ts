// The My games page's numbers: how your games went, your rating through them, and your games by time control and
// by opening.
import type { Color } from './evaluation'
import { ratingAfter } from './homeGames'
import { SOURCE_LABEL, type MyGame } from './myGames'
import type { Perf } from './profile'
import type { Speed } from './speed'

export interface Results {
  won: number
  drawn: number
  lost: number
}

export function results(games: MyGame[]): Results {
  const r = { won: 0, drawn: 0, lost: 0 }
  for (const g of games) {
    if (g.result === 'win') r.won++
    else if (g.result === 'loss') r.lost++
    else r.drawn++
  }
  return r
}

/** Ratings the line holds at most. */
const RATING_POINTS = 30
const WEEK_MS = 7 * 86400000

export interface RatingLine {
  /** "Blitz", with the site when your ratings are from more than one. */
  label: string
  /** Its speed: blitz, rapid… */
  speed: Speed
  now: number
  /** Where it stood along the way, oldest first, ending where it is now. */
  points: number[]
  /** How far it moved: in the last 7 days when where it stood then is known, else across the points. */
  change: number
  over: 'week' | 'points'
  /** You've played a rated game in the last 7 days. */
  lately: boolean
}

/** A rating's speed for Home's tile; UltraBullet goes with Bullet. */
const tileSpeed = (perf: Perf): Speed => {
  const speed = perf.id.split(':')[1]
  return speed === 'ultrabullet' ? 'bullet' : (speed as Speed)
}

/**
 * Home's rating, as the profile has it (`perfs`: its ratings, Lichess's own numbers in them): the one at `speed`, or
 * without one the rating you played in last. How far it moved this week, else across its points.
 */
export function perfLine(perfs: Perf[], speed?: Speed, now = Date.now()): RatingLine | null {
  const rated = perfs.filter((p) => p.rating != null)
  const latest = (p: Perf) => p.games[0]?.endedAt ?? 0
  const perf = speed ? rated.find((p) => tileSpeed(p) === speed) : rated.reduce<Perf | undefined>((a, p) => (!a || latest(p) > latest(a) ? p : a), undefined)
  if (!perf || perf.rating == null) return null
  const sites = new Set(rated.map((p) => p.source)).size > 1
  const label = sites ? `${perf.label}, ${SOURCE_LABEL[perf.source]}` : perf.label
  const points = perf.points.slice(-RATING_POINTS).map((p) => p.rating)
  if (points[points.length - 1] !== perf.rating) points.push(perf.rating)
  const base = { label, speed: tileSpeed(perf), now: perf.rating, points: points.slice(-RATING_POINTS), lately: Math.max(latest(perf), perf.points.at(-1)?.at ?? 0) > now - WEEK_MS }
  const before = perf.points.findLast((p) => p.at <= now - WEEK_MS)
  if (before) return { ...base, change: perf.rating - before.rating, over: 'week' }
  return { ...base, change: perf.rating - base.points[0], over: 'points' }
}

/** The speeds Home's rating can follow: the profile's ratings. */
export const perfSpeeds = (perfs: Perf[]): Speed[] => {
  const have = new Set(perfs.filter((p) => p.rating != null).map(tileSpeed))
  return (['bullet', 'blitz', 'rapid', 'classical', 'daily'] as const).filter((s) => have.has(s))
}

export interface Group extends Results {
  /** What the list is filtered by when the group is picked. */
  key: string
  label: string
  games: number
  /** Time controls: the site, when you have games from more than one. */
  site?: string
  /** Time controls: your rating after your latest game in it. */
  rating?: number | null
  /** Openings: the side you had. */
  color?: Color
}

/** A game's time control as a group's key: one per site, since each site rates its own. */
export const timeKey = (g: MyGame) => `${g.source}|${g.time}`

/** Your games by time control, most played first. */
export function byTimeControl(games: MyGame[]): Group[] {
  const groups = new Map<string, MyGame[]>()
  for (const g of games) groups.set(timeKey(g), [...(groups.get(timeKey(g)) ?? []), g])
  const sites = new Set(games.map((g) => g.source)).size > 1
  return [...groups]
    .map(([key, list]) => ({
      key,
      label: list[0].time,
      site: sites ? SOURCE_LABEL[list[0].source] : undefined,
      games: list.length,
      rating: ratingAfter(list[0]),
      ...results(list),
    }))
    .sort((a, b) => b.games - a.games)
}

const FAMILY_END = /^(.+?\b(?:Opening|Defen[cs]e|Game|Gambit|Attack|System))\b/

/**
 * An opening's family: "Sicilian Defense: Najdorf Variation" (Lichess) and "Sicilian Defense Najdorf Variation"
 * (Chess.com, from its link) are both "Sicilian Defense".
 */
export function openingFamily(name: string): string {
  const head = name.split(':')[0].trim()
  return FAMILY_END.exec(head)?.[1] ?? head
}

/** A game's opening as a group's key: its family and your side, since a defence you play and one you face aren't the same. */
export const openingKey = (g: MyGame) => (g.opening ? `${openingFamily(g.opening)}|${g.color}` : null)

/** Your most played openings, by family and side. */
export function byOpening(games: MyGame[], top = 6): Group[] {
  const groups = new Map<string, MyGame[]>()
  for (const g of games) {
    const key = openingKey(g)
    if (key) groups.set(key, [...(groups.get(key) ?? []), g])
  }
  // Sorted by games, ties to the one played most recently (the Map keeps first-seen order, newest first).
  return [...groups]
    .map(([key, list]) => ({ key, label: openingFamily(list[0].opening!), color: list[0].color, games: list.length, ...results(list) }))
    .sort((a, b) => b.games - a.games)
    .slice(0, top)
}
