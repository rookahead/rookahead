// The puzzle dashboard, under the Puzzles front: your rating's line, your themes as a web, the themes you solve least
// and most, and your numbers.
import { useState } from 'react'
import { Link } from '../../components/Link'
import { PuzzleCard, PuzzleStats } from '../../components/PuzzleStats'
import { themeName } from '../../lib/puzzles'
import type { PuzzleProgress, ThemeTally } from '../../lib/puzzleStore'
import { PRACTISE } from './Themes'

/** Played this often before a theme counts as one of yours (as Your themes on the themes page). */
const MIN_PLAYED = 3

/** Rows in each table. */
const ROWS = 5

/** Corners of the web at most: your most played themes. */
const AXES = 8

const percent = (t: ThemeTally) => Math.round((t.solved / t.played) * 100)

type Theme = [string, ThemeTally]

/** One table of themes: each one's name (opening its puzzles), how many you played, and how many you solved. */
function ThemeTable({ id, title, rows }: { id: string; title: string; rows: Theme[] }) {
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

const SIZE = 440
const MID = SIZE / 2
const R = 118
const RINGS = [25, 50, 75, 100]

/** Where a corner (`i` of `n`, the first at the top, going round clockwise) sits at `share` of the way out. */
function at(i: number, n: number, share: number) {
  const a = (i / n) * 2 * Math.PI - Math.PI / 2
  return { x: MID + Math.cos(a) * R * share, y: MID + Math.sin(a) * R * share }
}

const pts = (list: { x: number; y: number }[]) => list.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
const ring = (n: number, share: number) => pts(Array.from({ length: n }, (_, i) => at(i, n, share)))

/**
 * Your most played themes as the corners of a web, each as far out as the share you solve: the rim is every one solved.
 * Pointing at a corner (or tapping it) says its numbers; the coach's line under it names your best and worst.
 */
function ThemeWeb({ themes, say }: { themes: Theme[]; say: string }) {
  const [shown, setShown] = useState<number | null>(null)
  const n = themes.length
  const points = themes.map(([, t], i) => at(i, n, Math.max(0.04, percent(t) / 100)))
  const focus = shown != null ? themes[shown] : null
  return (
    <section className="home-card profile-stat-card dash-web" aria-labelledby="dash-web-head">
      <h2 id="dash-web-head">Your themes</h2>
      <figure className="dash-web-plot" onPointerLeave={() => setShown(null)}>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`Share solved: ${themes.map(([k, t]) => `${themeName(k)} ${percent(t)}%`).join(', ')}`}>
          {RINGS.map((r) => (
            <polygon key={r} className="dash-web-ring" points={ring(n, r / 100)} />
          ))}
          {themes.map(([key], i) => {
            const end = at(i, n, 1)
            return <line key={key} className="dash-web-axis" x1={MID} y1={MID} x2={end.x} y2={end.y} />
          })}
          <polygon className="dash-web-shape" points={pts(points)} />
          {points.map((p, i) => (
            <circle key={themes[i][0]} className="dash-web-dot" cx={p.x} cy={p.y} r={shown === i ? 6 : 4.5} />
          ))}
          {themes.map(([key], i) => {
            const l = at(i, n, 1.16)
            const anchor = Math.abs(l.x - MID) < 8 ? 'middle' : l.x > MID ? 'start' : 'end'
            return (
              <text key={key} className={`dash-web-label ${shown === i ? 'on' : ''}`} x={l.x} y={l.y} textAnchor={anchor} dominantBaseline="middle">
                {themeName(key)}
              </text>
            )
          })}
          {/* Each corner's target, bigger than its dot: the slice of the web around its line. */}
          {themes.map(([key], i) => (
            <polygon key={key} className="dash-web-hit" points={pts([{ x: MID, y: MID }, at(i - 0.5, n, 1.3), at(i, n, 1.3), at(i + 0.5, n, 1.3)])} onPointerEnter={() => setShown(i)} onPointerDown={() => setShown(i)} />
          ))}
        </svg>
        {focus && (
          <figcaption className="dash-web-tip">
            <b>{themeName(focus[0])}</b> {focus[1].solved} of {focus[1].played} solved · {percent(focus[1])}%
          </figcaption>
        )}
      </figure>
      <p className="dash-web-say">{say}</p>
    </section>
  )
}

/**
 * Your puzzles at a glance, under the Puzzles front: your rating over time and your themes as a web, side by side; the
 * themes you've played enough of, the weaker half to practise and the rest as your strengths, each opening its
 * puzzles; then the profile's puzzle numbers.
 */
export function PuzzleDashboard({ progress }: { progress: PuzzleProgress }) {
  const played = Object.entries(progress.themes ?? {}).filter(([key, t]) => PRACTISE.has(key) && t.played >= MIN_PLAYED)
  // Weakest first (the more played first among equals): the weaker half to practise, the rest, best first, your strengths.
  const order = [...played].sort(([, a], [, b]) => percent(a) - percent(b) || b.played - a.played)
  const half = Math.min(ROWS, Math.ceil(order.length / 2))
  const weakest = order.slice(0, half)
  const strongest = order.slice(half).reverse().slice(0, ROWS)
  const web = [...played].sort(([, a], [, b]) => b.played - a.played).slice(0, AXES)
  const weak = weakest[0]
  const strong = strongest[0]
  const say =
    weak && strong
      ? `You solve ${percent(strong[1])}% of your ${themeName(strong[0]).toLowerCase()} puzzles, but only ${percent(weak[1])}% of your ${themeName(weak[0]).toLowerCase()} ones.`
      : 'Play a few more rated puzzles and I’ll show you what you solve best, and worst.'
  return (
    <section className="puzzle-dash" aria-label="Your puzzles">
      <div className="profile-stat-pair dash-top">
        <PuzzleCard progress={progress} />
        {web.length >= 3 && <ThemeWeb themes={web} say={say} />}
      </div>
      {played.length > 0 && (
        <div className="profile-stat-pair">
          <ThemeTable id="dash-weak" title="Practise these" rows={weakest} />
          {strongest.length > 0 && <ThemeTable id="dash-strong" title="Your strengths" rows={strongest} />}
        </div>
      )}
      <PuzzleStats progress={progress} hideCard />
    </section>
  )
}
