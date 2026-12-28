// Your puzzle numbers: the puzzle dashboard's rating card, and the counts and bests on the profile's Stats.
import { useState } from 'react'
import { ClassIcon } from './ClassIcon'
import { Link } from './Link'
import { PeriodMenu } from './PeriodMenu'
import { FLAME } from './PuzzleIcons'
import { RatingGraph } from './RatingGraph'
import type { StatTab } from './StatTabs'
import { TAB_ICONS } from './Tabs'
import { sinceFor, type Period } from '../lib/legendary'
import { PUZZLE_PIECE } from '../lib/nav'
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

/** One number of the strip, over what it counts. */
const Num = ({ n, more, name }: { n?: number; more?: string; name: string }) => (
  <span>
    <span>
      <b className={n == null ? 'empty' : ''}>{n?.toLocaleString('en-US') ?? '–'}</b>
      {more && <small>{more}</small>}
    </span>
    <small>{name}</small>
  </span>
)

/** Your counts and bests at the rating card's foot, each kind behind its own mark: solved, Sprint, days in a row, mistakes. */
function PuzzleNumbers({ progress }: { progress: PuzzleProgress }) {
  return (
    <ul className="rating-card-nums">
      <li className="solved">
        <svg viewBox="0 0 256 256" aria-hidden>
          <path d={PUZZLE_PIECE} />
        </svg>
        <Num n={progress.solved} more={`of ${progress.played.toLocaleString('en-US')}`} name="Solved" />
      </li>
      <li className="sprint" aria-label="Puzzle Sprint bests">
        <svg viewBox="2.5 3 18 18" aria-hidden>
          {TAB_ICONS.sprint}
        </svg>
        {(Object.keys(SPRINT_MODES) as SprintMode[]).map((m) => (
          <Num key={m} n={progress.sprintBest[m]} name={SPRINT_MODES[m].label} />
        ))}
      </li>
      <li className="days">
        <svg viewBox="2.5 2.5 19 19" aria-hidden>
          <path d={FLAME} />
        </svg>
        <Num n={progress.days?.count ?? 0} more={`best ${progress.days?.best ?? 0}`} name="Days in a row" />
      </li>
      <li className="fixed">
        <ClassIcon cls="blunder" size={28} />
        <Num n={progress.mistakesSolved.length} name="Mistakes fixed" />
      </li>
    </ul>
  )
}

/**
 * Your puzzle rating, the puzzle dashboard's widest card: the number and how far it moved over the stretch of time
 * chosen, its line (with two rated puzzles or more in the history), and your counts and bests at the foot.
 */
export function PuzzleCard({ progress }: { progress: PuzzleProgress }) {
  const [range, setRange] = useState<Period>('all')
  const all = puzzlePoints(progress)
  const since = sinceFor(range)
  const points = all.filter((p) => p.at >= since)
  const first = points[0]
  const change = first ? Math.round(progress.rating) - first.rating : 0
  return (
    <section className="home-card rating-card" aria-labelledby="rating-head">
      <header className="rating-card-head">
        <span>
          <h2 id="rating-head">Puzzle rating</h2>
          <span className="rating-card-now">
            <b>{Math.round(progress.rating).toLocaleString('en-US')}</b>
            {points.length > 1 && (
              <small className={change > 0 ? 'up' : change < 0 ? 'down' : ''}>
                {signed(change)} <i>since {SHORT_DATE.format(first.at)}</i>
              </small>
            )}
          </span>
        </span>
        {all.length > 1 && <PeriodMenu value={range} options={RANGES} onChange={setRange} />}
      </header>
      {points.length > 1 ? (
        <RatingGraph points={points} />
      ) : all.length > 1 ? (
        <p className="rating-card-none">Not enough rated puzzles in this stretch. Try a longer one.</p>
      ) : (
        <p className="rating-card-empty">
          <Link to="/puzzles/rated" className="btn primary">
            Solve puzzles
          </Link>
        </p>
      )}
      <PuzzleNumbers progress={progress} />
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

/** Your puzzle numbers (or someone's), a card each, on the profile. */
export function PuzzleStats({ progress, theirs }: { progress: PuzzleProgress; theirs?: boolean }) {
  return (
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
  )
}

/** The same numbers as tabs, for a phone's profile (StatTabs.tsx). */
export const puzzleStatTabs = (progress: PuzzleProgress, theirs?: boolean): StatTab[] => [
  ['results', 'Rated puzzles', <PuzzleResults progress={progress} theirs={theirs} />],
  ['runs', 'Highlights', <PuzzleHighlights progress={progress} />],
]
