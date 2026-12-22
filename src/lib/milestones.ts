import type { Facts } from './feed'
import type { Perf } from './profile'
import { SPEED_LABEL, type Speed } from './speed'
import { levelAt, ranked, type Xp } from './xp'

// The milestones worth telling people about: a rating's next round hundred, a place in the week's first three for XP, days in
// a row on Rookahead, games won on Lichess and Legendary moves found. Each comes once (its `key`), with what the feed says of it (`facts`).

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
const WINS = [100, 250, 500, 1000]
const LEGENDS = [10, 25, 50, 100, 250, 500, 1000]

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

/** A round number of wins; past a thousand, every thousand. `since`: when it was first seen. */
export function winsMilestone(wins: number, since: (n: number) => number): Milestone | null {
  const n = wins >= 1000 ? Math.floor(wins / 1000) * 1000 : WINS.findLast((w) => w <= wins)
  return n ? { key: `wins:${n}`, at: since(n), facts: { what: 'wins', n } } : null
}

/** `at`: when each Legendary move was played, newest first. */
export function legendaryMilestone(at: readonly number[]): Milestone | null {
  const n = LEGENDS.findLast((l) => l <= at.length)
  return n ? { key: `legendary:${n}`, at: at[at.length - n], facts: { what: 'legendary', n } } : null
}

const PLACE_SAID = ['First in XP. Somebody had to be.', 'Second in XP. I’d want people to know.', 'Third in XP. A podium is a podium.']

const WINS_SAID: Record<number, string> = { 100: 'A hundred people blamed their mouse.', 250: 'Somebody should warn the others.', 500: 'Five hundred handshakes you enjoyed.', 1000: 'A thousand people went home annoyed.' }

/** What Cassie adds to it. */
export const quipOf = ({ what, n = 0 }: Facts) =>
  what === 'wins' ? (WINS_SAID[n] ?? 'That’s a lot of annoyed people.') : what === 'legendary' ? 'Leave some for the rest of us.' : what === 'streak' ? 'That deserves an audience.' : `${n + 100} should be worried.`

/** What you did, on its coin's page. */
export const reachedOf = ({ what, n = 0, speed }: Facts) =>
  what === 'wins' ? `${n.toLocaleString('en-US')} games won` : what === 'legendary' ? `${n} Legendary moves` : what === 'streak' ? `${n} days in a row` : `You reached ${n}${speed ? ` in ${speed.toLowerCase()}` : ''}`

/** What Cassie says of it. */
export const saidOf = (f: Facts) => (f.what === 'xp' ? PLACE_SAID[f.n! - 1] : f.what === 'rating' ? `${f.n}! ${quipOf(f)}` : `${reachedOf(f)}. ${quipOf(f)}`)
