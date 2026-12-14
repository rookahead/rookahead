// Your puzzle numbers, on the profile's Stats and the puzzle dashboard: the rating with its line, then the counts and bests.
import { useState, type KeyboardEvent } from 'react'
import { Link } from './Link'
import { PeriodMenu } from './PeriodMenu'
import { RatingGraph } from './RatingGraph'
import type { StatTab } from './StatTabs'
import { sinceFor, type Period } from '../lib/legendary'
import type { RatingPoint } from '../lib/profile'
import { localNoon, SPRINT_MODES, type SprintMode } from '../lib/puzzles'
import type { PuzzleProgress } from '../lib/puzzleStore'

const pct = (n: number, of: number) => `${Math.round((n / Math.max(1, of)) * 100)}%`
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0')
const SHORT_DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

/** The days kept from before the history begins: it has its latest puzzles one by one, and these the rest. */
function daysBefore(progress: PuzzleProgress): { at: number; rating: number; tried: number }[] {
  const oldest = progress.history?.find((e) => e.kind === 'rated' && e.at != null)?.at ?? Infinity
  const from = Number.isFinite(oldest) ? new Date(oldest).setHours(0, 0, 0, 0) : Infinity
  return Object.entries(progress.byDay ?? {})
    .map(([day, [rating, tried]]) => ({ at: localNoon(Number(day)), rating, tried }))
    .filter((d) => d.at < from)
}

/** When you did puzzles, a time for each: the history's, and the days' from before it. */
export const puzzleTimes = (progress: PuzzleProgress): number[] => [...daysBefore(progress).flatMap((d) => Array.from({ length: d.tried }, () => d.at)), ...(progress.history ?? []).flatMap((e) => e.at ?? [])]

/** Your rating at the end of each day from before the history begins, then after each rated puzzle in it. */
export function puzzlePoints(progress: PuzzleProgress): RatingPoint[] {
  const before = daysBefore(progress).map(({ at, rating }) => ({ at, rating }))
  const each = (progress.history ?? []).flatMap((e) => (e.kind === 'rated' && e.at != null && e.rating != null ? [{ at: e.at, rating: Math.round(e.rating) }] : []))
  return [...before, ...each]
}

const RANGES: [Period, string][] = [
  ['7d', '7 days'],
  ['30d', '30 days'],
  ['90d', '90 days'],
  ['all', 'All time'],
]

/**
 * Your puzzle rating: with two rated puzzles or more in the history, its line; before that, the numbers. Given
 * `onOpen` (the puzzle dashboard on desktop), the card is a button while closed: opened, it takes the row's width, with
 * a stretch of time to choose and a button to close it again. `ranged` (a phone's dashboard, where it's the screen's
 * width already): the stretch of time to choose, always there.
 */
export function PuzzleCard({ progress, open = false, onOpen, ranged = false }: { progress: PuzzleProgress; open?: boolean; onOpen?: (open: boolean) => void; ranged?: boolean }) {
  const [range, setRange] = useState<Period>('all')
  const all = puzzlePoints(progress)
  // Closed, it's all of it; opened (or always ranged), the stretch chosen.
  const ranges = open || ranged
  const since = ranges ? sinceFor(range) : -Infinity
  const points = all.filter((p) => p.at >= since)
  const first = points[0]
  const change = first ? Math.round(progress.rating) - first.rating : 0
  const opens = onOpen && !open && all.length > 1
  return (
    <section
      className={`home-card rating-card ${opens ? 'opens' : ''} ${open ? 'open' : ''}`}
      aria-labelledby="rating-head"
      {...(opens && { role: 'button', tabIndex: 0, 'aria-expanded': false, onClick: () => onOpen(true), onKeyDown: (e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen(true)) })}
    >
      <header className="rating-card-head">
        <span>
          <h2 id="rating-head">Puzzle rating</h2>
          <small>
            {progress.solved} solved of {progress.played} · best run {progress.bestStreak}
          </small>
        </span>
        <span className="rating-card-now">
          <b>{Math.round(progress.rating)}</b>
          {points.length > 1 && (
            <small className={change > 0 ? 'up' : change < 0 ? 'down' : ''}>
              {signed(change)} since {SHORT_DATE.format(first.at)}
            </small>
          )}
        </span>
      </header>
      {ranges && all.length > 1 && (
        <div className="rating-card-tools">
          <PeriodMenu value={range} options={RANGES} onChange={setRange} />
          {open && onOpen && (
            <button className="icon-btn rating-card-close" onClick={() => onOpen(false)} aria-label="Close the rating's line" title="Close">
              <svg viewBox="0 0 24 24" aria-hidden>
                <path d="M4 14h6v6M20 10h-6V4M14 10l6-6M4 20l6-6" />
              </svg>
            </button>
          )}
        </div>
      )}
      {points.length > 1 ? (
        <>
          <RatingGraph points={points} />
          <p className="rating-card-range">
            <span>
              High <b>{Math.max(...points.map((p) => p.rating))}</b>
            </span>
            <span>
              Low <b>{Math.min(...points.map((p) => p.rating))}</b>
            </span>
          </p>
        </>
      ) : ranges && all.length > 1 ? (
        <p className="rating-card-none">Not enough rated puzzles in this stretch. Try a longer one.</p>
      ) : (
        <p className="rating-card-empty">
          <Link to="/puzzles/rated" className="btn primary">
            Solve puzzles
          </Link>
        </p>
      )}
    </section>
  )
}

/** Your rated puzzles: tried, solved, failed. */
function PuzzleResults({ progress, theirs }: { progress: PuzzleProgress; theirs?: boolean }) {
  const failed = progress.played - progress.solved
  return (
    <ul className="stat-rows">
      <li>
        <span>Tried</span>
        <b>{progress.played}</b>
        <small />
      </li>
      <li>
        <span>Solved</span>
        <b>{progress.solved}</b>
        <small>{pct(progress.solved, progress.played)}</small>
      </li>
      <li>
        <span>Failed</span>
        <b>{failed}</b>
        <small>{pct(failed, progress.played)}</small>
      </li>
      {!theirs && (
        <li>
          <span>Mistakes from your games solved</span>
          <b>{progress.mistakesSolved.length}</b>
          <small />
        </li>
      )}
    </ul>
  )
}

/** Your runs, and your Sprint bests. */
function PuzzleHighlights({ progress }: { progress: PuzzleProgress }) {
  return (
    <ul className="stat-rows">
      <li>
        <span>Longest run</span>
        <b>{progress.bestStreak}</b>
        <small>now {progress.streak}</small>
      </li>
      <li>
        <span>Most days in a row</span>
        <b>{progress.days?.best ?? 0}</b>
        <small>now {progress.days?.count ?? 0}</small>
      </li>
      {(Object.keys(SPRINT_MODES) as SprintMode[]).map((m) => (
        <li key={m}>
          <span>Sprint, {SPRINT_MODES[m].label}</span>
          <b>{progress.sprintBest[m] ?? '–'}</b>
          <small />
        </li>
      ))}
    </ul>
  )
}

/** Your puzzle numbers (or someone's), a card each. */
export function PuzzleStats({ progress, hideCard = false, theirs }: { progress: PuzzleProgress; hideCard?: boolean; theirs?: boolean }) {
  return (
    <>
      {!hideCard && <PuzzleCard progress={progress} />}
      <div className="profile-stat-pair">
        <section className="home-card profile-stat-card" aria-labelledby="puzzle-results-head">
          <h2 id="puzzle-results-head">Rated puzzles</h2>
          <PuzzleResults progress={progress} theirs={theirs} />
        </section>
        <section className="home-card profile-stat-card" aria-labelledby="puzzle-runs-head">
          <h2 id="puzzle-runs-head">Highlights</h2>
          <PuzzleHighlights progress={progress} />
        </section>
      </div>
    </>
  )
}

/** The same numbers as tabs, for a phone's profile (StatTabs.tsx). */
export const puzzleStatTabs = (progress: PuzzleProgress, theirs?: boolean): StatTab[] => [
  ['results', 'Rated puzzles', <PuzzleResults progress={progress} theirs={theirs} />],
  ['runs', 'Highlights', <PuzzleHighlights progress={progress} />],
]
