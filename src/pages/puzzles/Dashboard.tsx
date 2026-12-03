// The puzzle dashboard: your rating's line, your numbers, and the kinds of puzzle you solve least and most.
import { CoachFace } from '../../components/CoachFace'
import { Link } from '../../components/Link'
import { PuzzleCard, PuzzleStats } from '../../components/PuzzleStats'
import { TypedLine } from '../../components/TypedLine'
import { themeName } from '../../lib/puzzles'
import type { PuzzleProgress, ThemeTally } from '../../lib/puzzleStore'
import { PRACTISE } from './Themes'

/** Played this often before a theme counts as one of yours (as Your themes on the themes page). */
const MIN_PLAYED = 3

/** Rows in each table. */
const ROWS = 5

const percent = (t: ThemeTally) => Math.round((t.solved / t.played) * 100)

/** One table of themes: each one's name (opening its puzzles), how many you played, and how many you solved. */
function ThemeTable({ id, title, rows }: { id: string; title: string; rows: [string, ThemeTally][] }) {
  return (
    <section className="home-card profile-stat-card" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <table className="profile-openings dash-themes">
        <thead>
          <tr>
            <th>Theme</th>
            <th>Played</th>
            <th>Solved</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([key, t]) => (
            <tr key={key}>
              <td>
                <Link to={`/puzzles/themes/${key}`}>{themeName(key)}</Link>
              </td>
              <td>{t.played}</td>
              <td>{percent(t)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

/**
 * Your puzzles at a glance: the coach on where you stand, your rating over time, the profile's puzzle numbers, then the
 * themes you've played enough of, the weakest to practise and the strongest, each opening its puzzles.
 */
export function DashboardView({ progress }: { progress: PuzzleProgress }) {
  const played = Object.entries(progress.themes ?? {}).filter(([key, t]) => PRACTISE.has(key) && t.played >= MIN_PLAYED)
  // Weakest first (the more played first among equals): the weaker half to practise, the rest, best first, your strengths.
  const order = [...played].sort(([, a], [, b]) => percent(a) - percent(b) || b.played - a.played)
  const half = Math.min(ROWS, Math.ceil(order.length / 2))
  const weakest = order.slice(0, half)
  const strongest = order.slice(half).reverse().slice(0, ROWS)
  const weak = weakest[0]
  const strong = strongest[0]
  const say =
    weak && strong && weak[0] !== strong[0]
      ? `You solve ${percent(strong[1])}% of your ${themeName(strong[0]).toLowerCase()} puzzles, but only ${percent(weak[1])}% of your ${themeName(weak[0]).toLowerCase()} ones. Practise those next?`
      : progress.played
        ? 'Play a few more rated puzzles and I’ll show you what you solve best, and worst.'
        : 'Solve some rated puzzles and your numbers show here.'
  return (
    <main className="themes-page dashboard-page">
      <header className="home-top start-coach themes-coach" role="status">
        <div className="home-coach">
          <span className="home-coach-face">
            <CoachFace happy={false} moodKey="dashboard" />
          </span>
          <div className="home-welcome">
            <h1 aria-label={say}>
              <TypedLine text={say} />
            </h1>
          </div>
        </div>
      </header>
      <div className="dash-cards">
        <PuzzleCard progress={progress} />
        {played.length > 0 && (
          <div className="profile-stat-pair">
            <ThemeTable id="dash-weak" title="Practise these" rows={weakest} />
            {strongest.length > 0 && <ThemeTable id="dash-strong" title="Your strengths" rows={strongest} />}
          </div>
        )}
        <PuzzleStats progress={progress} hideCard />
      </div>
    </main>
  )
}
