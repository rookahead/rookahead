// A finished Sprint run in numbers, for its results.

interface Played {
  rating: number
  solved: boolean
  /** How long it took, ms; missing from a run begun before times were kept. */
  ms?: number
}

export interface SprintStats {
  played: number
  solved: number
  /** Solved, of those played. */
  percent: number
  /** The most solved in a row. */
  inARow: number
  /** Time on the puzzles, all of them and each; null when any has no time. */
  ms: number | null
  perPuzzle: number | null
  /** The quickest solve, ms; null when none has its time. */
  fastest: number | null
  /** The highest-rated puzzle solved. */
  hardest: number | null
}

export function sprintStats(history: Played[]): SprintStats {
  const solved = history.filter((e) => e.solved)
  let row = 0
  let inARow = 0
  for (const e of history) {
    row = e.solved ? row + 1 : 0
    inARow = Math.max(inARow, row)
  }
  const timed = history.length > 0 && history.every((e) => e.ms !== undefined)
  const ms = timed ? history.reduce((sum, e) => sum + e.ms!, 0) : null
  const solves = solved.flatMap((e) => e.ms ?? [])
  return {
    played: history.length,
    solved: solved.length,
    percent: history.length ? Math.round((solved.length / history.length) * 100) : 0,
    inARow,
    ms,
    perPuzzle: ms === null ? null : ms / history.length,
    fastest: solves.length ? Math.min(...solves) : null,
    hardest: solved.length ? Math.max(...solved.map((e) => e.rating)) : null,
  }
}
