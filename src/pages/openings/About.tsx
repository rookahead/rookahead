// An opening's own page: a board that keeps playing it and what to know beside it, then why, the ideas, its lines, traps, famous
// games, its story and questions.
import { Chess } from 'chess.js'
import { startTransition, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Board } from '../../components/Board'
import { Link } from '../../components/Link'
import { MiniBoard } from '../../components/MiniBoard'
import { NavIcon } from '../../components/NavIcons'
import { courseState, type Course, type Opening, type OpeningProgress, type Scene } from '../../lib/courses'
import type { Settings } from '../../lib/settings'
import { transitionsDone } from '../../hooks/useSettled'
import { CoachTop } from '../play/CoachSetup'
import { CoachSays, KnownBar, sideName } from './parts'

const PARTS = [
  ['why', 'Why play it'],
  ['idea', 'The idea'],
  ['lines', 'Lines'],
  ['traps', 'Traps'],
  ['games', 'Famous games'],
  ['story', 'Story'],
  ['asked', 'Questions'],
] as const

/** Every position of a game or line, with the move that led to it. */
function useGame(moves: string) {
  return useMemo(() => {
    const chess = new Chess()
    const all: { fen: string; last?: [string, string] }[] = [{ fen: chess.fen() }]
    for (const san of moves.split(' ')) {
      const m = chess.move(san)
      all.push({ fen: chess.fen(), last: [m.from, m.to] })
    }
    return all
  }, [moves])
}

/** The opening on a real board, played over and over; with reduced motion, just where it ends. */
function Film({ opening, settings }: { opening: Opening; settings: Settings }) {
  const game = useGame(opening.moves)
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const [at, setAt] = useState(still ? game.length - 1 : 0)
  useEffect(() => {
    if (still) return
    const t = setTimeout(() => setAt((n) => (n + 1) % game.length), at === 0 ? 1000 : at === game.length - 1 ? 2600 : 800)
    return () => clearTimeout(t)
  }, [at, still, game])
  return <Board fen={game[at].fen} orientation={opening.side} lastMove={game[at].last as never} shapes={[]} theme={settings.boardTheme} coordinates={settings.coordinates} onMove={() => {}} viewOnly />
}

/** A famous game: it opens on its last position; Watch plays it from where the opening ends. */
function Famous({ game: g, from, side, settings }: { game: Course['famous'][number]; from: number; side: Opening['side']; settings: Settings }) {
  const game = useGame(g.moves)
  const end = game.length - 1
  const [at, setAt] = useState(end)
  const [playing, setPlaying] = useState(false)
  if (playing && at === end) setPlaying(false)
  useEffect(() => {
    if (!playing) return
    const t = setTimeout(() => setAt((n) => Math.min(end, n + 1)), 750)
    return () => clearTimeout(t)
  }, [playing, at, end])
  const step = (d: number) => {
    setPlaying(false)
    setAt((n) => Math.max(0, Math.min(end, n + d)))
  }
  return (
    <div className="home-card og-game">
      <MiniBoard fen={game[at].fen} orientation={side} theme={settings.boardTheme} lastMove={game[at].last} label={g.title} />
      <h3>{g.title}</h3>
      <small>{g.when}</small>
      <p>{g.text}</p>
      <div className="og-gc">
        <button
          className="og-watch"
          onClick={() => {
            if (!playing && at === end) setAt(from)
            setPlaying(!playing)
          }}
        >
          {playing ? 'Stop' : 'Watch'}
        </button>
        <span>
          {Math.ceil(at / 2)}/{Math.ceil(end / 2)}
        </span>
        <button onClick={() => step(-1)} disabled={at === 0} aria-label="Previous move">
          <NavIcon name="prev" />
        </button>
        <button onClick={() => step(1)} disabled={at === end} aria-label="Next move">
          <NavIcon name="next" />
        </button>
      </div>
    </div>
  )
}

const LOWEST = 400
const HIGHEST = 2600

/** The ratings an opening suits, on a scale of them all. */
function Rating({ range: [from, to] }: { range: [number, number] }) {
  const at = (r: number) => `${((r - LOWEST) / (HIGHEST - LOWEST)) * 100}%`
  return (
    <div>
      <dt>Rating</dt>
      <dd className="og-rating">
        {from} to {to}
        <span aria-hidden>
          <i style={{ left: at(from), right: `calc(100% - ${at(to)})` }} />
        </span>
      </dd>
    </div>
  )
}

export function About({ opening, course, progress, settings, phone }: { opening: Opening; course: Course; progress: OpeningProgress | undefined; settings: Settings; phone: boolean }) {
  const state = courseState(progress, course)
  const page = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState<string>(PARTS[0][0])
  // Growing out of its card, it's only what's in view: the dozen boards further down would hold it up.
  const [whole, setWhole] = useState(() => document.documentElement.dataset.zoom !== 'in')
  useEffect(() => {
    if (whole) return
    let left = false
    void transitionsDone().then(() => !left && startTransition(() => setWhole(true)))
    return () => {
      left = true
    }
  }, [whole])

  // The part you're reading is the one lit in the row of names (the last one, at the page's end).
  useEffect(() => {
    const look = () => {
      const top = (id: string) => page.current?.querySelector(`#og-${id}`)?.getBoundingClientRect().top ?? Infinity
      const end = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4
      setShown(end && window.scrollY > 0 ? PARTS[PARTS.length - 1][0] : ([...PARTS].reverse().find(([id]) => top(id) < 160) ?? PARTS[0])[0])
    }
    look()
    window.addEventListener('scroll', look, { passive: true })
    return () => window.removeEventListener('scroll', look)
  }, [])
  // On a phone the row is wider than the screen: it keeps the lit one in view.
  const names = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const on = names.current?.querySelector<HTMLElement>('.on')
    if (on) names.current!.scrollTo({ left: on.offsetLeft - 60, behavior: 'smooth' })
  }, [shown])

  const to = (line: string) => `/openings/${opening.id}/${line}`
  const picture = (at: string, arrow?: Scene['arrow'], label = opening.name) => <Picture moves={`${opening.moves} ${at}`} arrow={arrow} opening={opening} settings={settings} label={label} />
  const part = (id: (typeof PARTS)[number][0], body: ReactNode) => (
    <section id={`og-${id}`}>
      <h2>{PARTS.find((p) => p[0] === id)![1]}</h2>
      {body}
    </section>
  )

  const chips = (
    <ul className="og-chips">
      <li className={`op-side ${opening.side}`}>{sideName(opening.side)}</li>
      {course.chips.map((c) => (
        <li key={c}>{c}</li>
      ))}
    </ul>
  )
  const facts = (
    <dl className="og-facts">
      {opening.rating && <Rating range={opening.rating} />}
      {course.facts.map(([what, value]) => (
        <div key={what}>
          <dt>{what}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
  const go = state.known === state.total ? 'Play again' : state.begun ? 'Carry on' : 'Start learning'
  const act = (
    <div className="og-act">
      {state.begun && <KnownBar known={state.known} total={state.total} />}
      <p>
        {state.begun ? (
          <>
            <b>
              {state.known}/{state.total}
            </b>{' '}
            lines known
          </>
        ) : (
          <>
            <b>{state.total} lines</b> in {course.chapters.length} chapters
          </>
        )}
      </p>
      <Link to={to(state.next)} className="og-start">
        {go}
      </Link>
    </div>
  )
  const film = (
    <div className="og-film">
      <Film opening={opening} settings={settings} />
    </div>
  )

  return (
    <div className="og play-page puzzles-page" ref={page}>
      {phone && <CoachTop back={{ to: '/openings', name: 'Openings' }}>{null}</CoachTop>}
      <main>
        <header className="og-top">
          {phone ? (
            <>
              <h1>{opening.name}</h1>
              <p>{course.says}</p>
              {chips}
              {film}
              {act}
              {facts}
            </>
          ) : (
            <>
              <div className="og-left">
                <CoachSays moodKey={opening.id}>
                  <p>{course.says}</p>
                </CoachSays>
                {film}
              </div>
              <div className="og-panel">
                <Link to="/openings" className="og-crumb">
                  <NavIcon name="prev" />
                  Openings
                </Link>
                <h1>{opening.name}</h1>
                {chips}
                {facts}
                {act}
              </div>
            </>
          )}
        </header>
        <nav className="og-nav" aria-label="On this page">
          <div ref={names}>
            {PARTS.filter(([id]) => id !== 'games' || course.famous.length > 0).map(([id, name]) => (
              <button key={id} className={shown === id ? 'on' : undefined} onClick={() => page.current?.querySelector(`#og-${id}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>
                {name}
              </button>
            ))}
          </div>
        </nav>
        <div className="og-body">
          {part(
            'why',
            <div className="og-why">
              {course.why.map(([title, text]) => (
                <div key={title}>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              ))}
            </div>,
          )}
          {whole && (
            <>
              {part(
                'idea',
                <div className="og-three wide">
                  {course.ideas.map((s) => (
                    <div key={s.title}>
                      {picture(s.at, s.arrow, s.title)}
                      <h3>{s.title}</h3>
                      <p>{s.text}</p>
                    </div>
                  ))}
                </div>,
              )}
              {part(
                'lines',
                <div className="og-lines">
                  {course.chapters.map((c) => {
                    const known = c.lines.filter((l) => state.of(l.id) === 2).length
                    return (
                      <Link key={c.name} to={to((c.lines.find((l) => state.of(l.id) !== 2) ?? c.lines[0]).id)} className="home-card">
                        {picture(c.at, undefined, c.name)}
                        <span>
                          <strong>{c.name}</strong>
                          <small>{c.about}</small>
                          <em>{state.begun ? `${known}/${c.lines.length} lines known` : `${c.lines.length} ${c.lines.length === 1 ? 'line' : 'lines'}`}</em>
                        </span>
                      </Link>
                    )
                  })}
                </div>,
              )}
              {part(
                'traps',
                <div className="og-three">
                  {course.traps.map((t) => (
                    <Link key={t.line} to={to(t.line)} className="home-card og-trap">
                      {picture(t.at, t.arrow, t.title)}
                      <h3>{t.title}</h3>
                      <p>{t.text}</p>
                      <em>
                        Try it
                        <NavIcon name="next" />
                      </em>
                    </Link>
                  ))}
                </div>,
              )}
              {course.famous.length > 0 && part(
                'games',
                <div className="og-three">
                  {course.famous.map((g) => (
                    <Famous key={g.title} game={g} from={opening.moves.split(' ').length} side={opening.side} settings={settings} />
                  ))}
                </div>,
              )}
              {part(
                'story',
                <ol className="og-story">
                  {course.story.map(([when, text]) => (
                    <li key={when}>
                      <b>{when}</b>
                      <p>{text}</p>
                    </li>
                  ))}
                </ol>,
              )}
              {part(
                'asked',
                <div className="og-asked">
                  {course.asked.map(([q, a]) => (
                    <details key={q}>
                      <summary>
                        {q}
                        <svg className="line-icon" viewBox="0 0 24 24" aria-hidden>
                          <path d="m6 9 6 6 6-6" />
                        </svg>
                      </summary>
                      <p>{a}</p>
                    </details>
                  ))}
                </div>,
              )}
              <Link to={to(state.next)} className="og-start og-last">
                {go}
              </Link>
            </>
          )}
        </div>
      </main>
    </div>
  )
}

/** The position after some moves, with the next one as an arrow. */
function Picture({ moves, arrow, opening, settings, label }: { moves: string; arrow?: [string, string]; opening: Opening; settings: Settings; label: string }) {
  const game = useGame(moves)
  const { fen, last } = game[game.length - 1]
  return <MiniBoard fen={fen} orientation={opening.side} theme={settings.boardTheme} lastMove={last} arrow={arrow} label={label} />
}
