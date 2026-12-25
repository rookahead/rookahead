import type { MyGame } from './myGames'
import { localDayNumber, localNoon } from './puzzles'
import { visitedDays, type PuzzleProgress } from './puzzleStore'
import type { CachedReview } from './reviewCache'

/**
 * Days Rookahead was certainly open, from what was done on them: a puzzle solved or a game reviewed. Visits were kept
 * for a fortnight only until every day was, so this brings back most of the earlier ones.
 */
export function daysWithSomethingDone(progress: PuzzleProgress, reviews: Record<string, CachedReview>, today: number): number[] {
  const days = visitedDays(progress.days)
  for (const day of Object.keys(progress.byDay ?? {})) days.add(Number(day))
  const times = [...(progress.history ?? []).map((e) => e.at), ...Object.values(reviews).map((r) => r.at)]
  for (const at of times) if (at) days.add(localDayNumber(new Date(at)))
  return [...days].filter((d) => Number.isInteger(d) && d <= today)
}

/**
 * When you were on Rookahead, for the profile's Activity: a time for each day you came, and one for each game played and
 * reviewed here. Games brought in from Chess.com and Lichess aren't in it: those days were spent there.
 */
export function timesHere(progress: PuzzleProgress, games: MyGame[], reviews: Record<string, CachedReview>, today: number): number[] {
  const came = new Set([...visitedDays(progress.visits), ...daysWithSomethingDone(progress, reviews, today)])
  return [...[...came].map(localNoon), ...playedHere(games), ...Object.values(reviews).flatMap((r) => r.at || [])]
}

/** When the games played on Rookahead ended. */
export const playedHere = (games: MyGame[]): number[] => games.filter((g) => g.source === 'rookahead').map((g) => g.endedAt)
