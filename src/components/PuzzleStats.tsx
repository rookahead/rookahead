// Your puzzle numbers, on the profile's Stats and the puzzle dashboard: the rating with its line, then the counts and bests.
import { Link } from './Link'
import { RatingGraph } from './RatingGraph'
import type { RatingPoint } from '../lib/profile'
import { SPRINT_MODES, type SprintMode } from '../lib/puzzles'
import type { PuzzleProgress } from '../lib/puzzleStore'

const pct = (n: number, of: number) => `${Math.round((n / Math.max(1, of)) * 100)}%`
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0')
const SHORT_DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

/** Your rating after each rated puzzle the history has a time for. */
export function puzzlePoints(progress: PuzzleProgress): RatingPoint[] {
  return (progress.history ?? []).flatMap((e) => (e.kind === 'rated' && e.at != null && e.rating != null ? [{ at: e.at, rating: Math.round(e.rating) }] : []))
}

/** Your puzzle rating: with two rated puzzles or more in the history, its line; before that, the numbers. */
export function PuzzleCard({ progress }: { progress: PuzzleProgress }) {
  const points = puzzlePoints(progress)
  const first = points[0]
  const change = first ? Math.round(progress.rating) - first.rating : 0
  return (
    <section className="home-card rating-card" aria-labelledby="rating-head">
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

/** Your puzzle numbers: the rating, how many you've solved, your runs, and your Sprint bests. */
export function PuzzleStats({ progress, hideCard = false }: { progress: PuzzleProgress; hideCard?: boolean }) {
  const failed = progress.played - progress.solved
  return (
    <>
      {!hideCard && <PuzzleCard progress={progress} />}
      <div className="profile-stat-pair">
        <section className="home-card profile-stat-card" aria-labelledby="puzzle-results-head">
          <h2 id="puzzle-results-head">Rated puzzles</h2>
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
            <li>
              <span>Mistakes from your games solved</span>
              <b>{progress.mistakesSolved.length}</b>
              <small />
            </li>
          </ul>
        </section>
        <section className="home-card profile-stat-card" aria-labelledby="puzzle-runs-head">
          <h2 id="puzzle-runs-head">Highlights</h2>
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
        </section>
      </div>
    </>
  )
}
