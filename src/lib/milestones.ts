import type { Facts } from './feed'
import type { Perf } from './profile'
import { SPEED_LABEL, type Speed } from './speed'
import { levelAt, ranked, type Xp } from './xp'

// The milestones worth telling people about: a rating's next round hundred, a place in the week's first three for XP, and
// days in a row on Rookahead. Each comes once (its `key`), with what the feed says of it (`facts`).

export interface Milestone {
  key: string
  at: number
  facts: Facts
}

const DAY_MS = 86400000
/** A rating reached longer ago than this isn't news. */
const NEWS_MS = 30 * DAY_MS
/** A place with less XP than this in the week was hardly fought for. */
const LEAST_XP = 100
const STREAKS = [7, 30, 50, 100, 200, 365, 500, 1000]

/** The last round hundred reached for the first time, going up: one you'd been over before isn't reached again. */
export function hundredOf(points: readonly { at: number; rating: number }[]): { n: number; at: number } | null {
  let best = points[0]?.rating ?? 0
  let hit: { n: number; at: number } | null = null
  for (const { at, rating } of points) {
    if (Math.floor(rating / 100) > Math.floor(best / 100)) hit = { n: Math.floor(rating / 100) * 100, at }
    best = Math.max(best, rating)
  }
  return hit
}

/** Each rating's, once a speed: 1700 in blitz and 1700 in rapid are two. */
export function ratingMilestones(perfs: readonly Perf[], now = Date.now()): Milestone[] {
  return perfs.flatMap(({ id, points }) => {
    const speed = SPEED_LABEL[id.split(':')[1] as Speed]
    const hit = speed && hundredOf(points)
    if (!hit || hit.at < now - NEWS_MS) return []
    const before = points.findLast((p) => p.at <= now - 7 * DAY_MS)
    const change = before ? points[points.length - 1].rating - before.rating : 0
    return [{ key: `rating:${speed}:${hit.n}`, at: hit.at, facts: { what: 'rating' as const, n: hit.n, speed, change: change > 0 ? change : undefined } }]
  })
}

/** This week's Monday, "2026-12-21" (UTC, as the leaderboard counts). */
export const mondayOf = (now: number) => new Date(now - ((new Date(now).getUTCDay() + 6) % 7) * DAY_MS).toISOString().slice(0, 10)

export interface Place {
  /** The week it's of (mondayOf). */
  week: string
  place: number
  xp: Xp
}

/** Where you stand this week; null when you've no XP in it, or aren't on the list. */
export function placeOf(players: readonly { username: string; xp: Xp }[], username: string, now = Date.now()): Place | null {
  const row = ranked(players, 'week').find((r) => r.player.username.toLowerCase() === username.toLowerCase())
  return row?.place ? { week: mondayOf(now), place: row.place, xp: row.player.xp } : null
}

/** One of the week's first three; once you've told people of a place, only a better one is news. */
export function placeMilestone(p: Place | null, told: (key: string) => boolean, now = Date.now()): Milestone | null {
  if (!p || p.week !== mondayOf(now) || p.place > 3 || p.xp.week < LEAST_XP) return null
  const key = (place: number) => `xp:${p.week}:${place}`
  for (let better = 1; better < p.place; better++) if (told(key(better))) return null
  // It's of its week, so what you've reached in it comes before.
  return { key: key(p.place), at: Date.parse(p.week), facts: { what: 'xp', n: p.place, xp: p.xp.week, own: levelAt(p.xp.total).level } }
}

export function streakMilestone(days: number, level?: number, now = Date.now()): Milestone | null {
  const n = STREAKS.findLast((s) => s <= days)
  return n ? { key: `streak:${n}`, at: now - (days - n) * DAY_MS, facts: { what: 'streak', n, own: level } } : null
}

const PLACE_SAID = ['First in XP. Somebody had to be.', 'Second in XP. I’d want people to know.', 'Third in XP. A podium is a podium.']

/** What Cassie says of it. */
export const saidOf = ({ what, n = 0 }: Facts) =>
  what === 'xp' ? PLACE_SAID[n - 1] : what === 'streak' ? `${n} days in a row. That deserves an audience.` : `${n}! ${n + 100} should be worried.`
