import { useEffect, useState } from 'react'
import { CoachFace } from '../../components/CoachFace'
import { Link } from '../../components/Link'
import { TypedLine } from '../../components/TypedLine'
import { fetchThemes } from '../../lib/puzzleData'
import { themeName } from '../../lib/puzzles'
import type { PuzzleProgress } from '../../lib/puzzleStore'
import { THEME_GROUPS } from '../../lib/puzzleThemes'

const num = (n: number) => n.toLocaleString('en-US')

/** The counts, kept once fetched, so coming back shows them on the first frame. */
let counts: Record<string, number> | null = null

const SAY = 'Pick a kind of puzzle. I’ll find ones near your rating.'

/** Kinds of puzzle worth practising on their own: Your themes leaves out the phases and the goals and lengths. */
export const PRACTISE = new Set(THEME_GROUPS.filter((g) => ['Tactics', 'Mates', 'Deeper ideas'].includes(g.name)).flatMap((g) => g.themes.map(([key]) => key)))

/** Played this often before a theme shows in Your themes. */
const MIN_PLAYED = 3

/** Your themes: the most cards shown. */
const MAX_YOURS = 10

const percent = (t: { solved: number; played: number }) => Math.round((t.solved / t.played) * 100)

/**
 * Puzzle themes: the coach's line, as on the Puzzles front; then Your themes, the kinds you've played (from rated
 * puzzles) weakest first, each with how many you solved and a bar, the weakest with Practise this; then every kind of
 * puzzle, in groups (tactics, mates, deeper ideas, phases, goals), each a card with its line and how many puzzles there
 * are. A card opens puzzles of that kind near your rating (/puzzles/themes/fork).
 */
export function ThemesView({ progress }: { progress: PuzzleProgress }) {
  const [shown, setShown] = useState(counts)
  useEffect(() => {
    if (counts) return
    fetchThemes().then(
      (index) => {
        counts = Object.fromEntries(Object.entries(index.themes).map(([k, v]) => [k, v.count]))
        setShown(counts)
      },
      () => {},
    )
  }, [])
  // The ones played enough to say something, weakest first (the more played first among equals).
  const yours = Object.entries(progress.themes ?? {})
    .filter(([key, t]) => PRACTISE.has(key) && t.played >= MIN_PLAYED)
    .sort(([, a], [, b]) => percent(a) - percent(b) || b.played - a.played)
    .slice(0, MAX_YOURS)
  return (
    <main className="themes-page">
      <header className="home-top start-coach themes-coach" role="status">
        <div className="home-coach">
          <span className="home-coach-face">
            <CoachFace happy={false} moodKey="themes" />
          </span>
          <div className="home-welcome">
            <h1 aria-label={SAY}>
              <TypedLine text={SAY} />
            </h1>
          </div>
        </div>
      </header>
      {yours.length > 0 && (
        <section className="themes-group" aria-labelledby="themes-yours">
          <h2 id="themes-yours">Your themes</h2>
          <ul className="themes-grid">
            {yours.map(([key, t], i) => {
              const weakest = i === 0 && t.solved < t.played
              return (
                <li key={key}>
                  <Link to={`/puzzles/themes/${key}`} className="home-card theme-card theme-yours">
                    <strong>{themeName(key)}</strong>
                    <span className="theme-score">
                      <b>{t.solved}</b> of {t.played} solved · {percent(t)}%
                    </span>
                    <span className={`theme-bar ${weakest ? 'weak' : ''}`} role="progressbar" aria-label={`${themeName(key)}: solved`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent(t)}>
                      <i style={{ width: `${percent(t)}%` }} />
                    </span>
                    {weakest && <span className="theme-go">Practise this →</span>}
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      )}
      {THEME_GROUPS.map((group) => (
        <section key={group.name} className="themes-group" aria-labelledby={`themes-${group.name}`}>
          <h2 id={`themes-${group.name}`}>{group.name}</h2>
          <ul className="themes-grid">
            {group.themes.map(([key, line]) => (
              <li key={key}>
                <Link to={`/puzzles/themes/${key}`} className="home-card theme-card">
                  <strong>{themeName(key)}</strong>
                  <span>{line}</span>
                  {/* Its room is kept while the counts come, so nothing moves when they do. */}
                  <small>{shown?.[key] ? `${num(shown[key])} puzzles` : ' '}</small>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  )
}
