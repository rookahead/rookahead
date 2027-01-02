// A finished Sprint run: its numbers, and the puzzles played as small boards in the big board's place.
import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react'
import { PillTabs } from '../../components/PillTabs'
import { MiniBoard } from '../../components/MiniBoard'
import { FactIcon } from '../../components/PuzzleIcons'
import { ScrollHandle } from '../../components/ScrollHandle'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { parsePuzzleLine, playerColor, positionAfter } from '../../lib/puzzles'
import type { Settings } from '../../lib/settings'
import { sprintStats } from '../../lib/sprintStats'
import { clockFace } from './shared'

export interface RunEntry {
  id: string
  rating: number
  solved: boolean
  /** The puzzle itself, to open it again, and how long it took, ms; missing from a run begun before they were kept. */
  line?: string
  ms?: number
}

/** How many boards are drawn at first, and more each time you near the last: a run can be hundreds long. */
const BOARDS = 48

/** Which of the run's puzzles show. */
export type Shown = 'all' | 'missed'

const num = (n: number) => n.toLocaleString('en-US')

/** How long one puzzle took: "8s". */
export const secondsText = (ms: number) => `${Math.max(1, Math.round(ms / 1000))}s`

type Icon = ComponentProps<typeof FactIcon>['name']

/** The run in six numbers, in the run's card. With a clock (`timed`) the total says nothing, so it's your fastest solve. */
export function RunStats({ history, timed }: { history: RunEntry[]; timed: boolean }) {
  const s = sprintStats(history)
  const rows: [Icon, string, string][] = [
    ['attempted', 'Attempted', String(s.played)],
    ['accuracy', 'Accuracy', `${s.percent}%`],
    ['streak', 'Longest streak', String(s.inARow)],
    timed ? ['fastest', 'Fastest solve', s.fastest === null ? '–' : secondsText(s.fastest)] : ['clock', 'Total time', s.ms === null ? '–' : clockFace(Math.round(s.ms / 1000))],
    ['average', 'Avg time', s.perPuzzle === null ? '–' : `${(s.perPuzzle / 1000).toFixed(1)}s`],
    ['difficulty', 'Hardest solved', s.hardest === null ? '–' : num(s.hardest)],
  ]
  return (
    <dl className="rp-facts sr-facts">
      {rows.map(([icon, label, value]) => (
        <div key={label}>
          <dt>
            <i className={icon}>
              <FactIcon name={icon} />
            </i>
            {label}
          </dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** One puzzle: the position you had to solve, its rating (main blue for a solve, red for a miss) and your time. */
function PuzzleTile({ entry, line, settings, onOpen }: { entry: RunEntry; line: string; settings: Settings; onOpen: () => void }) {
  const view = useMemo(() => {
    const puzzle = parsePuzzleLine(line)
    if (!puzzle) return null
    try {
      const first = puzzle.moves[0]
      return { fen: positionAfter(puzzle, [first]).fen(), color: playerColor(puzzle), lastMove: [first.slice(0, 2), first.slice(2, 4)] as [string, string] }
    } catch {
      return null
    }
  }, [line])
  if (!view) return null
  const how = entry.solved ? 'Solved' : 'Missed'
  return (
    <button className="sr-item" onClick={onOpen} aria-label={`${how}, rated ${entry.rating}. Open this puzzle`} title="Open this puzzle">
      <MiniBoard fen={view.fen} orientation={view.color} theme={settings.boardTheme} lastMove={view.lastMove} />
      <span className="sr-cap">
        <i className={entry.solved ? '' : 'lost'}>{entry.rating}</i>
        {entry.ms !== undefined && secondsText(entry.ms)}
      </span>
    </button>
  )
}

/**
 * The run's puzzles, all or only the missed ones; each opens on the big board (`onOpen`, its place in the run).
 * `from`: the one just looked at, brought back into view.
 */
export function RunPuzzles({ history, shown, onShown, from, settings, onOpen }: { history: RunEntry[]; shown: Shown; onShown: (s: Shown) => void; from: number | null; settings: Settings; onOpen: (index: number) => void }) {
  const phone = useMediaQuery('(max-width: 1140px)')
  const grid = useRef<HTMLDivElement>(null)
  const [first] = useState(from)
  useEffect(() => {
    if (first !== null) grid.current?.querySelector(`[data-at="${first}"]`)?.scrollIntoView({ block: 'center' })
  }, [first])
  const [drawn, setDrawn] = useState(BOARDS + (from ?? 0))
  const end = useRef<HTMLDivElement>(null)
  const listed = history.map((e, i) => [e, i] as const).filter(([e]) => e.line && (shown === 'all' || !e.solved))
  const more = listed.length > drawn
  useEffect(() => {
    if (!more || !end.current) return
    const near = new IntersectionObserver(([e]) => e.isIntersecting && setDrawn((n) => n + BOARDS), { root: phone ? null : grid.current, rootMargin: '600px' })
    near.observe(end.current)
    return () => near.disconnect()
  }, [more, drawn, phone])
  const missed = history.filter((e) => !e.solved).length
  const none = shown === 'missed' && !missed
  return (
    <section className="sr-puzzles" aria-label="Puzzles played">
      <header className="sr-head">
        <h2>Puzzles played</h2>
        <PillTabs
          label="Puzzles shown"
          value={shown}
          options={[
            ['all', `All ${history.length}`],
            ['missed', `Missed ${missed}`],
          ]}
          onChange={onShown}
        />
      </header>
      {none && <p className="sr-none">You didn’t miss any.</p>}
      <div className="sr-grid" ref={grid}>
        {listed.slice(0, drawn).map(([e, i]) => (
          <div key={i} data-at={i}>
            <PuzzleTile entry={e} line={e.line!} settings={settings} onOpen={() => onOpen(i)} />
          </div>
        ))}
        {more && <div ref={end} aria-hidden />}
      </div>
      {!phone && <ScrollHandle target={grid} />}
    </section>
  )
}
