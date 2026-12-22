import { chapterAt } from './puzzlePath'

// XP and levels. The database works XP out from what an account has done (supabase/schema.sql, xp_by_day: the amounts
// there and here go together); `earn` says the same a moment sooner, for the page, and `dayLog` says where a day's came
// from. XP only ever grows; the leaderboard counts a week's or a month's.

export interface Xp {
  /** All of it: the level. */
  total: number
  /** Since Monday, and since the 1st (UTC). */
  week: number
  month: number
}

export type XpSpan = 'week' | 'month'

/** The most a day gives for each kind. */
const MOST = { reviews: 100, puzzles: 150, games: 100, visits: 10 }
export const XP_A_DAY = MOST.reviews + MOST.puzzles + MOST.games + MOST.visits

/** The things that earn it, as the database counts them (schema.sql, my_xp). */
export type XpKind = 'visit' | 'review' | 'puzzle' | 'mistake' | 'daily' | 'sprint' | 'won' | 'drawn' | 'lost'

export type XpIcon = 'review' | 'puzzle' | 'game' | 'visit'

/** What earns it, as the page lists it: the most a day, where it's a kind's first. */
export const XP_FOR: readonly { what: string; xp: number; most?: string; icon: XpIcon }[] = [
  { what: 'Review a game', xp: 20, most: `${MOST.reviews} a day`, icon: 'review' },
  { what: 'Solve a puzzle', xp: 10, most: `${MOST.puzzles} a day`, icon: 'puzzle' },
  { what: 'Fix a mistake', xp: 10, icon: 'puzzle' },
  { what: 'Solve the daily puzzle', xp: 20, most: 'once a day', icon: 'puzzle' },
  { what: 'Solve one in Sprint', xp: 2, icon: 'puzzle' },
  { what: 'Win a game', xp: 20, most: `${MOST.games} a day`, icon: 'game' },
  { what: 'Lose or draw a game', xp: 10, icon: 'game' },
  { what: 'Open Rookahead', xp: MOST.visits, most: 'once a day', icon: 'visit' },
]

/** The level (from 1), the XP into it and what it takes: 100 for the first, and 25 more each time. */
export function levelAt(total: number): { level: number; into: number; need: number } {
  const { index, into, need } = chapterAt(total)
  return { level: index + 1, into, need }
}

/** Most XP in `span` first, then those with none in it, who have no place; each group otherwise in the order it came. */
export function ranked<T extends { xp: Xp }>(players: readonly T[], span: XpSpan): { player: T; place: number | null }[] {
  return [...players].sort((a, b) => b.xp[span] - a.xp[span]).map((player, i) => ({ player, place: player.xp[span] ? i + 1 : null }))
}

/** What a day (UTC) has earned so far, each kind up to its limit. */
export interface XpDay {
  date: string
  reviews: number
  puzzles: number
  /** Of the puzzles', the daily's: it counts once. */
  daily: number
  games: number
}

export const NOTHING_YET: XpDay = { date: '', reviews: 0, puzzles: 0, daily: 0, games: 0 }

/** What a line in the usage log earns, by the database's rules (xp_by_day), and the day with it in. The visit isn't here: it has no moment to show. */
export function earn(day: XpDay, event: string, detail: string): { day: XpDay; xp: number } {
  const add = (kind: 'reviews' | 'puzzles' | 'games', xp: number) => {
    const next = Math.min(MOST[kind], day[kind] + xp)
    return { day: { ...day, [kind]: next }, xp: next - day[kind] }
  }
  if (event === 'review_done') return add('reviews', 20)
  if (event === 'bot_game' || event === 'online_game') return add('games', detail === 'win' || detail.endsWith('-win') ? 20 : 10)
  if (event !== 'puzzle_solved') return { day, xp: 0 }
  if (detail === 'daily') {
    if (day.daily) return { day, xp: 0 }
    const got = add('puzzles', 20)
    return { ...got, day: { ...got.day, daily: 1 } }
  }
  return add('puzzles', detail === 'sprint' ? 2 : detail === 'rated' || detail === 'mistake' ? 10 : 0)
}

/** Each kind in the log: one and several of them, what each gives, and whose limit it's under. */
const KINDS: Record<XpKind, { one: string; many: string; xp: number; of: keyof typeof MOST; icon: XpIcon; once?: boolean }> = {
  daily: { one: 'Daily puzzle', many: 'Daily puzzle', xp: 20, of: 'puzzles', icon: 'puzzle', once: true },
  puzzle: { one: 'Puzzle solved', many: 'Puzzles solved', xp: 10, of: 'puzzles', icon: 'puzzle' },
  mistake: { one: 'Mistake fixed', many: 'Mistakes fixed', xp: 10, of: 'puzzles', icon: 'puzzle' },
  sprint: { one: 'Sprint puzzle solved', many: 'Sprint puzzles solved', xp: 2, of: 'puzzles', icon: 'puzzle' },
  review: { one: 'Game reviewed', many: 'Games reviewed', xp: 20, of: 'reviews', icon: 'review' },
  won: { one: 'Game won', many: 'Games won', xp: 20, of: 'games', icon: 'game' },
  drawn: { one: 'Game drawn', many: 'Games drawn', xp: 10, of: 'games', icon: 'game' },
  lost: { one: 'Game lost', many: 'Games lost', xp: 10, of: 'games', icon: 'game' },
  visit: { one: 'Opened Rookahead', many: 'Opened Rookahead', xp: 10, of: 'visits', icon: 'visit', once: true },
}
const ORDER = Object.keys(KINDS) as XpKind[]

export interface XpRow {
  kind: XpKind
  what: string
  icon: XpIcon
  /** How many; null for what counts once a day. */
  count: number | null
  xp: number
}

/** Where a day's XP came from: a row for each kind, stopping at its limit as the day's XP does, so the rows add up to it. */
export function dayLog(counts: Partial<Record<XpKind, number>>): { rows: XpRow[]; xp: number } {
  const used = { reviews: 0, puzzles: 0, games: 0, visits: 0 }
  const rows = ORDER.flatMap((kind): XpRow[] => {
    const n = counts[kind] ?? 0
    if (n <= 0) return []
    const { one, many, xp, of, icon, once } = KINDS[kind]
    const got = Math.min(MOST[of] - used[of], xp * (once ? 1 : n))
    used[of] += got
    return [{ kind, what: n === 1 ? one : many, icon, count: once ? null : n, xp: got }]
  })
  return { rows, xp: rows.reduce((sum, r) => sum + r.xp, 0) }
}

export interface LogDay {
  /** "2026-12-22", UTC. */
  day: string
  rows: XpRow[]
  xp: number
}

/** What the database sent (my_xp), made safe: the newest day first, days that earned nothing left out. */
export function readLog(raw: unknown): LogDay[] | null {
  if (!Array.isArray(raw)) return null
  const days = new Map<string, Partial<Record<XpKind, number>>>()
  for (const r of raw as (Record<string, unknown> | null)[]) {
    if (typeof r?.day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(r.day) || !ORDER.includes(r.kind as XpKind) || typeof r.n !== 'number') continue
    days.set(r.day, { ...days.get(r.day), [r.kind as XpKind]: r.n })
  }
  return [...days]
    .map(([day, counts]) => ({ day, ...dayLog(counts) }))
    .filter((d) => d.rows.length)
    .sort((a, b) => b.day.localeCompare(a.day))
}
