import { chapterAt } from './puzzlePath'

// XP and levels. The database works XP out from what an account has done (supabase/schema.sql, xp_by_day: the amounts
// there and here go together); nothing here adds any. XP only ever grows; the ranking on Players counts a week's or a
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
