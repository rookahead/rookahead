// Puzzle history: the puzzles you finished, newest first, as small boards, as the Legendary moves page has them.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from '../../components/Link'
import { MiniBoard } from '../../components/MiniBoard'
import { sinceFor, type Period } from '../../lib/legendary'
import { dayLabel } from '../../lib/myGames'
import { parsePuzzleLine, playerColor, positionAfter, themeName, type Puzzle } from '../../lib/puzzles'
import type { HistoryEntry, PuzzleProgress } from '../../lib/puzzleStore'
import type { Settings } from '../../lib/settings'
import { PRACTISE } from './Themes'
import { replayPuzzle } from './shared'

const num = (n: number) => n.toLocaleString('en-US')

type Result = 'all' | 'solved' | 'missed'

const RESULTS: [Result, string][] = [
  ['all', 'All'],
  ['solved', 'Solved'],
  ['missed', 'Missed'],
]

const PERIODS: [Period, string][] = [
  ['7d', '7 days'],
  ['30d', '30 days'],
  ['all', 'All time'],
]

interface Row {
  entry: HistoryEntry
  puzzle: Puzzle
  key: string
}

/** The kind of puzzle it was, in a word: the daily puzzle, else its first theme worth naming. */
const kindOf = (r: Row) => {
  const theme = r.puzzle.themes.find((t) => PRACTISE.has(t))
  return r.entry.kind === 'daily' ? 'Daily puzzle' : theme ? themeName(theme) : 'Rated puzzle'
}

/** One finished puzzle: the position you had to solve, solved or missed and when, then its kind and rating. Opens it again. */
function HistoryCard({ row, settings }: { row: Row; settings: Settings }) {
  const { entry, puzzle } = row
  const first = puzzle.moves[0]
  const fen = useMemo(() => positionAfter(puzzle, [first]).fen(), [puzzle, first])
  return (
    <button className="legendary-card history-card" onClick={() => replayPuzzle(entry.line)} title="Play it again">
      <MiniBoard fen={fen} orientation={playerColor(puzzle)} theme={settings.boardTheme} lastMove={[first.slice(0, 2), first.slice(2, 4)]} label={`${entry.won ? 'Solved' : 'Missed'}: ${kindOf(row)}`} />
      <span className="legendary-meta">
        <strong className={entry.won ? 'won' : 'lost'}>{entry.won ? 'Solved' : 'Missed'}</strong>
        {entry.at != null && <span>{dayLabel(entry.at)}</span>}
      </span>
      <span className="legendary-vs">
        {kindOf(row)} · {num(puzzle.rating)}
      </span>
    </button>
  )
}

/**
 * The stretch of time, as one chip that opens a short menu under it (the gear menu's rows): the stretch chosen
 * ticked. Its right edge stays in line with the chip's.
 */
function PeriodMenu({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<{ top: number; right: number } | null>(null)
  useEffect(() => {
    if (!at) return
    menu.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus({ preventScroll: true })
    const close = () => setAt(null)
    const onDown = (e: PointerEvent) => !menu.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node) && close()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      close()
      button.current?.focus()
    }
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close, true)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close, true)
    }
  }, [at])
  const toggle = () => {
    const r = button.current?.getBoundingClientRect()
    setAt(at || !r ? null : { top: Math.round(r.bottom + 6), right: Math.round(window.innerWidth - r.right) })
  }
  const name = PERIODS.find(([p]) => p === value)?.[1]
  return (
    <>
      <button ref={button} className="filter-chip all period-chip" onClick={toggle} aria-haspopup="menu" aria-expanded={!!at} aria-label={`When: ${name}`}>
        {name}
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {at &&
        createPortal(
          <div ref={menu} className="gear-menu period-menu" style={at} role="menu" aria-label="When">
            {PERIODS.map(([p, text]) => (
              <button
                key={p}
                className="gear-menu-row"
                role="menuitemradio"
                aria-checked={p === value}
                onClick={() => {
                  setAt(null)
                  onChange(p)
                }}
              >
                {text}
                {p === value && (
                  <svg className="period-tick" viewBox="0 0 24 24" aria-hidden>
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                )}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}

/** The coach's line over your history: how many you solved of all you've finished. */
export function historySay(progress: PuzzleProgress) {
  const all = progress.history ?? []
  return all.length ? `You solved ${num(all.filter((e) => e.won).length)} of ${num(all.length)}. Tap one to play it again.` : 'The puzzles you finish will collect here.'
}

/**
 * The Puzzles front's History tab: every puzzle you've finished (rated, themes and the daily), newest first, to see by
 * result and time; one opens on the board to play again.
 */
export function HistoryBody({ progress, settings }: { progress: PuzzleProgress; settings: Settings }) {
  const [result, setResult] = useState<Result>('all')
  const [period, setPeriod] = useState<Period>('all')
  const rows = useMemo(
    () =>
      (progress.history ?? [])
        .flatMap((entry, i) => {
          const puzzle = parsePuzzleLine(entry.line)
          return puzzle ? [{ entry, puzzle, key: `${entry.at ?? i}:${puzzle.id}` }] : []
        })
        .reverse(),
    [progress.history],
  )
  const since = sinceFor(period)
  // The last results from before the history kept times show under All time only.
  const inPeriod = period === 'all' ? rows : rows.filter((r) => r.entry.at != null && r.entry.at >= since)
  const counts = { all: inPeriod.length, solved: inPeriod.filter((r) => r.entry.won).length, missed: inPeriod.filter((r) => !r.entry.won).length }
  const shown = result === 'all' ? inPeriod : inPeriod.filter((r) => r.entry.won === (result === 'solved'))
  return rows.length === 0 ? (
    <section className="home-card legendary-empty">
      <h2>No puzzles yet</h2>
      <p>Every puzzle you finish, rated or the daily one, collects here to play again.</p>
      <Link to="/puzzles/rated" className="btn accent-btn">
        Solve a puzzle
      </Link>
    </section>
  ) : (
    <section className="games-card history-list" aria-label="Your puzzles">
      <header className="home-card-head games-toolbar">
        <div className="filter-chips" role="radiogroup" aria-label="Result">
          {RESULTS.map(([r, text]) => (
            <button key={r} role="radio" aria-checked={result === r} className={`filter-chip all ${result === r ? 'on' : ''}`} onClick={() => setResult(r)}>
              {text}
              <span className="filter-count">{counts[r]}</span>
            </button>
          ))}
        </div>
        <PeriodMenu value={period} onChange={setPeriod} />
      </header>
      {shown.length ? (
        <ul className="legendary-grid history-grid">
          {shown.map((row) => (
            <li key={row.key}>
              <HistoryCard row={row} settings={settings} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="games-empty">
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M8 3v3M16 3v3M4 9h16M5 5h14v15H5z" />
          </svg>
          <p>
            <strong>None in this range</strong>
            <span>Try a longer stretch of time, or All time.</span>
          </p>
        </div>
      )}
    </section>
  )
}
