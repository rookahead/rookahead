// Practise next, beside the Puzzles front's tabs: your weakest theme, with a puzzle of that kind you met.
import { useMemo } from 'react'
import { Link } from '../../components/Link'
import { MiniBoard } from '../../components/MiniBoard'
import { parsePuzzleLine, playerColor, positionAfter, themeName } from '../../lib/puzzles'
import type { PuzzleProgress } from '../../lib/puzzleStore'
import type { Settings } from '../../lib/settings'
import { yourThemes } from './Dashboard'

/**
 * Your weakest theme (of those you've played enough of) and how much of it you solve, over a puzzle of that kind from
 * your history (the last you missed, else the last you met), as the position you had to solve. The card opens that
 * theme's puzzles. None while every theme you've played is all solved.
 */
export function PractiseNext({ progress, settings }: { progress: PuzzleProgress; settings: Settings }) {
  const weak = yourThemes(progress).find(([, t]) => t.solved < t.played)
  const key = weak?.[0]
  const history = progress.history
  const shown = useMemo(() => {
    if (!key) return null
    const met = [...(history ?? [])].reverse().flatMap((e) => {
      const puzzle = parsePuzzleLine(e.line)
      return puzzle?.themes.includes(key) ? [{ won: e.won, puzzle }] : []
    })
    const one = met.find((m) => !m.won) ?? met[0]
    if (!one) return null
    const first = one.puzzle.moves[0]
    return { fen: positionAfter(one.puzzle, [first]).fen(), orientation: playerColor(one.puzzle), lastMove: [first.slice(0, 2), first.slice(2, 4)] as [string, string] }
  }, [key, history])
  if (!weak || !key) return null
  const share = Math.round((weak[1].solved / weak[1].played) * 100)
  return (
    <Link to={`/puzzles/themes/${key}`} className="home-card practise-next" aria-label={`Practise next: ${themeName(key)}, you solve ${share}%`}>
      <strong>Practise next</strong>
      <small>
        {themeName(key)} · you solve {share}%
      </small>
      {shown && (
        <span className="practise-next-board">
          <MiniBoard fen={shown.fen} orientation={shown.orientation} theme={settings.boardTheme} lastMove={shown.lastMove} label={`A ${themeName(key).toLowerCase()} puzzle`} />
        </span>
      )}
    </Link>
  )
}
