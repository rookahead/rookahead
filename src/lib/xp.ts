import { chapterAt } from './puzzlePath'

// XP and levels. The database works XP out from what an account has done (supabase/schema.sql, xp_by_day: the amounts
// there and here go together); `earn` says the same a moment sooner, for the page. XP only ever grows; the leaderboard counts a week's or a
// month's.

export interface Xp {
  /** All of it: the level. */
  total: number
  /** Since Monday, and since the 1st (UTC). */
  week: number
  month: number
}

export type XpSpan = 'week' | 'month'

/** What earns it, as the page lists it. */
export const XP_FOR: readonly (readonly [string, number])[] = [
  ['Review a game', 20],
  ['Win a game', 20],
  ['Lose or draw a game', 10],
  ['Solve the daily puzzle', 20],
  ['Solve a puzzle', 10],
  ['Fix a mistake', 10],
  ['Solve one in Sprint', 2],
  ['Come back each day', 10],
]
export const XP_A_DAY = 360

/** The level (from 1), the XP into it and what it takes: the puzzle path's steps, 100 and 25 more each time. */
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
  const add = (kind: 'reviews' | 'puzzles' | 'games', xp: number, most: number) => {
    const next = Math.min(most, day[kind] + xp)
    return { day: { ...day, [kind]: next }, xp: next - day[kind] }
  }
  if (event === 'review_done') return add('reviews', 20, 100)
  if (event === 'bot_game' || event === 'online_game') return add('games', detail === 'win' || detail.endsWith('-win') ? 20 : 10, 100)
  if (event !== 'puzzle_solved') return { day, xp: 0 }
  if (detail === 'daily') {
    if (day.daily) return { day, xp: 0 }
    const got = add('puzzles', 20, 150)
    return { ...got, day: { ...got.day, daily: 1 } }
  }
  return add('puzzles', detail === 'sprint' ? 2 : detail === 'rated' || detail === 'mistake' ? 10 : 0, 150)
}
