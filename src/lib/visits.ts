import { localDayNumber } from './puzzles'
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
