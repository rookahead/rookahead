// Puzzle history: the puzzles you finished, newest first, as small boards, as the Legendary moves page has them.
import { useMemo, useState } from 'react'
import { CoachFace } from '../../components/CoachFace'
import { Link } from '../../components/Link'
import { MiniBoard } from '../../components/MiniBoard'
import { TypedLine } from '../../components/TypedLine'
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

/** Every puzzle you've finished (rated, themes and the daily), newest first; one opens on the board to play again. */
export function HistoryView({ progress, settings }: { progress: PuzzleProgress; settings: Settings }) {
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
  const say = rows.length ? `You solved ${counts.solved} of ${num(counts.all)}. Tap one to play it again.` : 'The puzzles you finish will collect here.'
  return (
    <main className="themes-page history-page">
      <header className="home-top start-coach themes-coach" role="status">
        <div className="home-coach">
          <span className="home-coach-face">
            <CoachFace happy={false} moodKey="history" />
          </span>
          <div className="home-welcome">
            <h1 aria-label={say}>
              <TypedLine text={say} />
            </h1>
          </div>
        </div>
      </header>
      {rows.length === 0 ? (
        <section className="home-card legendary-empty">
          <h2>No puzzles yet</h2>
          <p>Every puzzle you finish, rated or the daily one, collects here to play again.</p>
          <Link to="/puzzles/rated" className="btn accent-btn">
            Solve a puzzle
          </Link>
        </section>
      ) : (
        <section className="home-card games-card" aria-label="Your puzzles">
          <header className="home-card-head games-toolbar">
            <div className="filter-chips" role="radiogroup" aria-label="Result">
              {RESULTS.map(([r, text]) => (
                <button key={r} role="radio" aria-checked={result === r} className={`filter-chip all ${result === r ? 'on' : ''}`} onClick={() => setResult(r)}>
                  {text}
                  <span className="filter-count">{counts[r]}</span>
                </button>
              ))}
            </div>
            <div className="filter-chips games-sources" role="radiogroup" aria-label="When">
              {PERIODS.map(([p, text]) => (
                <button key={p} role="radio" aria-checked={period === p} className={`filter-chip all ${period === p ? 'on' : ''}`} onClick={() => setPeriod(p)}>
                  {text}
                </button>
              ))}
            </div>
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
      )}
    </main>
  )
}
