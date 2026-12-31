import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import playDark from '../assets/start/play-dark.webp'
import playLight from '../assets/start/play-light.webp'
import puzzlesDark from '../assets/start/puzzles-dark.webp'
import puzzlesLight from '../assets/start/puzzles-light.webp'
import { CassieStage, cassieTop } from '../components/CassieStage'
import { ClassIcon } from '../components/ClassIcon'
import { DemoBoard } from '../components/HomeArt'
import { FriendRooks } from '../components/HomePlay'
import { LichessLogo } from '../components/LichessLogo'
import { Link } from '../components/Link'
import { OpenGameDialog } from '../components/LoadGameDialog'
import { PuzzleIcon } from '../components/PuzzleIcons'
import { COACH_EYES, COACH_EYE_Y, COACH_HEAD } from '../components/RookCoach'
import { RookLogo } from '../components/RookLogo'
import { SPEED_ICON } from '../components/SpeedIcon'
import { TestAppButton } from '../components/TestApp'
import { UsernameForm } from '../components/UsernameForm'
import { StackedWordmark } from '../components/Wordmark'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useMyGames } from '../hooks/useMyGames'
import { ACCOUNTS_ENABLED, openAccountPage } from '../lib/account'
import { unreviewed } from '../lib/batchReview'
import { CLASS_INFO, type MoveClass } from '../lib/classify'
import { timeText } from '../lib/clock'
import { hasGuestGames } from '../lib/getStarted'
import { inApp } from '../lib/install'
import { LEVELS } from '../lib/levels'
import type { OnlineClock } from '../lib/lichessPlay'
import { loadOnlineSetup, saveOnlineSetup } from '../lib/onlineSetup'
import { loadSetup, saveSetup } from '../lib/playStore'
import { navigate } from '../lib/router'
import type { Settings } from '../lib/settings'
import { LOGOS } from '../lib/siteLogos'
import { yearSeason } from '../lib/yearCard'
import { LEVEL_LINES } from './play/cassieLines'
import { ITALIAN, OPERA, OPERA_CHANCES, PUZZLE, PUZZLE_MOVES, type Line, type Shown } from './start/games'
import { cornerOf, holdsStill, showBoard, wait, type ShowArrow, type ShowBoard } from './start/showBoard'
import './start/start.css'

interface Props {
  theme: 'dark' | 'light'
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => void
  /** To their games: Home as it is for everyone else. */
  onEnter: () => void
  /** A game has been put in the session: show Analysis. */
  onOpenAnalysis: () => void
}

const go = (path: string) => () => navigate(path)

/** The page a guest gets at rookahead.com: what Rookahead does, one thing a screen, each with its own button. */
export function GetStartedPage({ theme, settings, updateSettings, onEnter, onOpenAnalysis }: Props) {
  const phone = useMediaQuery('(max-width: 1140px)')
  const [back] = useState(hasGuestGames)
  const [asking, setAsking] = useState(false)
  const [loadOpen, setLoadOpen] = useState(false)
  const form = useRef<HTMLDivElement>(null)

  // The way in: your games if they're here, else whose games to get, at the top.
  const start = () => {
    if (back) return onEnter()
    setAsking(true)
    window.scrollTo({ top: 0, behavior: holdsStill() ? 'auto' : 'smooth' })
  }
  useEffect(() => {
    if (asking) form.current?.querySelector('input')?.focus({ preventScroll: true })
  }, [asking])

  const username = (
    <div className="gs-form" ref={form}>
      <UsernameForm
        onSaved={(site, name) => {
          updateSettings(site === 'chesscom' ? { chesscomUser: name } : { lichessUser: name })
          onEnter()
        }}
      />
      <button className="gs-link" onClick={() => setLoadOpen(true)}>
        Paste a PGN
      </button>
    </div>
  )

  return (
    <>
      <div className="gs">
        <header className="gs-head">
          <span className="gs-brand">
            <RookLogo />
            <StackedWordmark />
          </span>
          {ACCOUNTS_ENABLED && (
            <>
              <button className="gs-login" onClick={() => openAccountPage('login')}>
                Log in
              </button>
              <button className="gs-signup" onClick={() => openAccountPage('signup')}>
                Sign up
              </button>
            </>
          )}
        </header>

        <main>
          <section className="gs-hero">
            <div className="gs-words">
              {yearSeason() && (
                <Link to="/2026" className="gs-year">
                  <svg viewBox="0 0 100 104" aria-hidden>
                    <path d="M4 4H22V15H39V4H61V15H78V4H96V100H4Z" fill="#fff" />
                    <path d="M28 50q9-13 18 0M62 50q9-13 18 0" fill="none" stroke="#111" strokeWidth="7" strokeLinecap="round" />
                  </svg>
                  Your 2026 rewind
                  <svg className="gs-year-go" viewBox="0 0 24 24" aria-hidden>
                    <path d="M9 5l7 7-7 7" />
                  </svg>
                </Link>
              )}
              <h1>
                Play. Review. <span>Get better.</span>
              </h1>
              {back && !asking ? (
                <>
                  <Waiting settings={settings} />
                  <button className="gs-go" onClick={onEnter}>
                    Open my games
                  </button>
                  <button className="gs-link" onClick={() => setAsking(true)}>
                    Use another username
                  </button>
                </>
              ) : (
                <>
                  <p>
                    Games, puzzles and reviews, all free.
                    <br />
                    No account needed to start.
                  </p>
                  {asking ? (
                    username
                  ) : (
                    <button className="gs-go" onClick={start}>
                      Get started
                    </button>
                  )}
                </>
              )}
            </div>
            <HeroGame />
          </section>

          <section className="gs-section gs-wide">
            <div className="gs-words">
              <h2>Every move, explained</h2>
              <p>That’s a real game from 1858. Paul Morphy gave up his queen to win it, and our coach talks you through it.</p>
              <button className="gs-go" onClick={start}>
                Review my games
              </button>
            </div>
            <Explained />
          </section>
          <div className="gs-verdicts">
            {VERDICTS.map((cls) => (
              <span key={cls}>
                <ClassIcon cls={cls} size={54} />
                {CLASS_INFO[cls].label}
              </span>
            ))}
          </div>

          <section className="gs-section gs-left">
            <PuzzleToTry />
            <div className="gs-words">
              <h2>Your mistakes become puzzles</h2>
              <p>Rookahead turns the chances you missed into puzzles. Try this one: White has mate in two.</p>
              <button className="gs-go" onClick={go('/puzzles')}>
                Solve puzzles
              </button>
            </div>
          </section>

          <Cassies />

          <section className="gs-section">
            <div className="gs-words">
              <h2>Play people, or learn as you play</h2>
              <p>Meet real players near your rating, challenge a friend, or let the coach stop you when you slip and show you why.</p>
              <button className="gs-go" onClick={go('/play')}>
                Play now
              </button>
            </div>
            <div className="gs-tiles">
              <Online />
              <Link to="/play/coach" className="gs-tile">
                Coach<small>Learn with live feedback</small>
                <DemoBoard />
              </Link>
              <Link to="/play/friend" className="gs-tile">
                Play a friend<small>Blitz, rapid or classical</small>
                <FriendRooks />
              </Link>
            </div>
          </section>

          <section className="gs-section gs-left">
            <Together />
            <div className="gs-words">
              <h2>Study together on one board</h2>
              <p>Share a link and up to eight of you follow every move and arrow live. Pass the board to anyone.{phone && ' On computers for now.'}</p>
              {!phone && (
                <button className="gs-go" onClick={go('/bootcamp')}>
                  Start a Bootcamp
                </button>
              )}
            </div>
          </section>

          {!inApp() && (
            <section className="gs-section">
              <div className="gs-words">
                <h2>Be first on the Android app</h2>
                <p>It’s almost on Google Play. Help us test it before everyone else gets it.</p>
                <TestAppButton className="gs-go" phone={phone}>
                  Test the Android app
                </TestAppButton>
              </div>
              <div className="gs-phones" aria-hidden>
                {[
                  [playDark, playLight],
                  [puzzlesDark, puzzlesLight],
                ].map(([dark, light]) => (
                  <span key={dark}>
                    {/* Not lazy: a Firefox just opened can leave a lazy picture out for good. */}
                    <img src={theme === 'dark' ? dark : light} alt="" fetchPriority="low" width={412} height={860} />
                  </span>
                ))}
              </div>
            </section>
          )}

          <section className="gs-end">
            <h2>What did you miss in your last game?</h2>
            <button className="gs-go" onClick={start}>
              {back ? 'Open my games' : 'Get started'}
            </button>
            <span className="gs-peek">
              <Face />
            </span>
          </section>
        </main>

        <footer className="gs-foot">
          <div>
            <span className="gs-brand">
              <RookLogo />
              <StackedWordmark />
            </span>
            <span className="gs-social">
              {LOGOS.map((l) => (
                <a key={l.name} href={l.href} aria-label={l.name} title={l.name}>
                  <svg viewBox="0 0 24 24" aria-hidden>
                    <path d={l.d} />
                  </svg>
                </a>
              ))}
            </span>
            <small>
              © {new Date().getFullYear()} Rookahead
              <br />
              Free and open source
            </small>
          </div>
          {FOOT.map(([name, links]) => (
            <nav key={name} aria-label={name}>
              <b>{name}</b>
              {links.map(([label, path]) =>
                // The blog and the site's own pages aren't the app's.
                OWN_PAGES.test(path) ? (
                  <a key={path} href={path}>
                    {label}
                  </a>
                ) : (
                  <Link key={path} to={path}>
                    {label}
                  </Link>
                ),
              )}
            </nav>
          ))}
        </footer>
      </div>
      <OpenGameDialog open={loadOpen} onClose={() => setLoadOpen(false)} settings={settings} updateSettings={updateSettings} onOpenAnalysis={onOpenAnalysis} first="pgn" />
    </>
  )
}

const VERDICTS: MoveClass[] = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder']

const OWN_PAGES = /^\/(blog|about|donate|privacy)/
const FOOT: [string, [string, string][]][] = [
  [
    'Play',
    [
      ['Play online', '/play/online'],
      ['Play a friend', '/play/friend'],
      ['Play Cassie', '/play/computer'],
      ['Play with the coach', '/play/coach'],
    ],
  ],
  [
    'Improve',
    [
      ['Game review', '/analysis'],
      ['Puzzles', '/puzzles'],
      ['Daily puzzle', '/puzzles/daily'],
      ['Puzzle Sprint', '/puzzles/sprint'],
      ['Analysis board', '/board'],
      ['Bootcamp', '/bootcamp'],
    ],
  ],
  [
    'Rookahead',
    [
      ['What’s new', '/blog/whats-new'],
      ['Blog', '/blog'],
      ['About', '/about'],
      ['Support us', '/donate'],
      ['Privacy', '/privacy'],
    ],
  ],
]

/** Back again: what's here, and how many of this week's games haven't been reviewed (the sidebar's count). */
function Waiting({ settings }: { settings: Settings }) {
  const { games, reviews } = useMyGames({ chesscom: settings.chesscomUser, lichess: settings.lichessUser })
  const [weekAgo] = useState(() => Date.now() - 7 * 86400000)
  const count = unreviewed(games, reviews).filter((g) => g.endedAt > weekAgo).length
  return (
    <p>
      {count === 0 ? 'Your games are still here.' : count === 1 ? 'Your games are still here, and one is waiting for a review.' : `Your games are still here, and ${count} are waiting for a review.`}
    </p>
  )
}

/** Our face on this page: the coach's head, its eyes on the square a move lands on (`look`, in the drawing's units). */
function Face({ happy = false, look }: { happy?: boolean; look?: [number, number] }) {
  return (
    <svg className={`gs-face ${happy ? 'happy' : ''}`} viewBox="16 10 88 86" aria-hidden>
      <path className="coach-face-head" d={COACH_HEAD} />
      <g className="gs-eyes" style={look && { translate: `${look[0].toFixed(1)}px ${look[1].toFixed(1)}px` }}>
        {COACH_EYES.map((x) => (
          <ellipse key={x} cx={x} cy={COACH_EYE_Y} rx="6" ry="8.5" />
        ))}
      </g>
      <path className="coach-face-happy" d="M38 55Q45 44 52 55M68 55Q75 44 82 55" />
    </svg>
  )
}

/** A board of ours on an element, for as long as it's on the page. */
function useShowBoard(line: Line, winner = false) {
  const el = useRef<HTMLDivElement>(null)
  const board = useRef<ShowBoard | null>(null)
  useEffect(() => {
    board.current = showBoard(el.current!, line, { winner })
    return () => {
      board.current?.destroy()
      board.current = null
    }
  }, [line, winner])
  return [el, board] as const
}

const { positions: GAME } = OPERA
const END = GAME.length - 1
/** The hero starts where Morphy's attack does. */
const FIRST = 10
/** The verdicts worth a badge there: the good ones it's about, and the mistakes. */
const BADGED: MoveClass[] = ['brilliant', 'great', 'mistake']
/** The move about to be played, with our best-move arrow, and what the last one threatens. */
const NEXT: Record<number, string> = { 10: 'f1c4', 12: 'f3b3', 16: 'c1g5', 18: 'c3b5', 20: 'c4b5', 22: 'e1c1', 24: 'd1d7', 26: 'h1d1', 28: 'b5d7', 30: 'b3b8', 32: 'd1d8' }
const AFTER: Record<number, ShowArrow[]> = { 11: [['f3f7', 'mate']], 13: [['c4f7', 'threat'], ['b3b7', 'threat']] }
/** How long each position stays, on top of the move itself: a real game's pace, longer where there's something to read. */
const restOf = (ply: number, cls?: MoveClass) =>
  ply === END ? 2400 : cls === 'brilliant' ? 1350 : cls === 'mistake' ? 620 : cls ? 480 : AFTER[ply] ? (ply === 11 ? 800 : 520) : NEXT[ply] ? 250 : 170

/** The top: Morphy's Opera game from the moment it gets good, over and over, Cassie watching. A click holds it; so does scrolling past. */
function HeroGame() {
  const [el, board] = useShowBoard(OPERA, true)
  const [face, setFace] = useState<{ happy: boolean; look?: [number, number] }>({ happy: false })
  const held = useRef({ click: false, away: false })
  const resume = useRef<(() => void) | null>(null)
  const changed = () => {
    if (held.current.click || held.current.away) return
    resume.current?.()
    resume.current = null
  }

  useEffect(() => {
    const b = board.current!
    let on = true
    const watch = (p: Shown) => {
      const [x, y] = cornerOf(p.to!)
      setFace({ happy: p.cls === 'brilliant' || p.cls === 'great', look: [(x - 84) / 13, y / 60 + 1] })
    }
    const point = (ply: number) => b.arrows([...(AFTER[ply] ?? []), ...(NEXT[ply] ? [[NEXT[ply], 'best'] as ShowArrow] : [])])
    const run = async () => {
      let ply = FIRST
      b.set(GAME[ply])
      point(ply)
      await wait(900)
      while (on) {
        if (held.current.click || held.current.away) await new Promise<void>((r) => (resume.current = r))
        if (!on) return
        if (ply === END) {
          ply = FIRST
          b.arrows([])
          await b.jump(GAME[ply])
          if (!on) return
          watch(GAME[ply])
          point(ply)
          await wait(900)
          continue
        }
        const p = GAME[++ply]
        const cls = p.cls && BADGED.includes(p.cls) ? p.cls : undefined
        b.arrows([])
        const move = b.play(p, cls, { fast: true, say: true })
        setTimeout(() => on && watch(p), 60)
        await move
        if (!on) return
        point(ply)
        await wait(restOf(ply, cls))
      }
    }
    if (holdsStill()) {
      b.set(GAME[31], 'brilliant', { say: true })
      watch(GAME[31])
    } else void run()
    const seen = new IntersectionObserver(([e]) => {
      held.current.away = !e.isIntersecting
      changed()
    })
    seen.observe(el.current!)
    return () => {
      on = false
      resume.current?.()
      resume.current = null
      seen.disconnect()
    }
  }, [board, el])

  return (
    <div className="gs-stage">
      <span className="gs-peek">
        <Face {...face} />
      </span>
      <div
        ref={el}
        className="gs-board"
        role="img"
        aria-label="Paul Morphy’s Opera game of 1858, playing itself"
        onClick={() => {
          held.current.click = !held.current.click
          changed()
        }}
      />
    </div>
  )
}

/** The game's two great moments, said the way a person would. */
const MOMENTS: { ply: number; says: string }[] = [
  { ply: 19, says: 'A brilliant sacrifice! This is the right idea.' },
  { ply: 31, says: 'You sacrifice the queen for checkmate. Legendary move!!' },
]
const graphY = (ply: number) => 1.06 - OPERA_CHANCES[ply]

/** The same game, reviewed: the board, its graph, Cassie telling you about it. The first moment plays once it's on screen. */
function Explained() {
  const [el, board] = useShowBoard(OPERA, true)
  const [moment, setMoment] = useState(0)
  const [ply, setPly] = useState(MOMENTS[0].ply - 1)
  const [says, setSays] = useState<string | null>(null)
  // Counts what's been asked for, so one telling stops where the next begins.
  const job = useRef(0)

  const tell = async (at: number, goOn = false) => {
    const mine = ++job.current
    const b = board.current
    const gone = () => mine !== job.current || !board.current
    if (!b) return
    const { ply: there, says: text } = MOMENTS[at]
    setMoment(at)
    if (holdsStill()) {
      const p = GAME[at ? END : there]
      b.set(p, p.cls, { say: true })
      setPly(at ? END : there)
      return setSays(text)
    }
    const play = (to: number, cls?: MoveClass) => {
      setPly(to)
      return b.play(GAME[to], cls, { say: true })
    }
    b.arrows([])
    setSays(null)
    await b.jump(GAME[there - 1])
    if (gone()) return
    await wait(350)
    if (gone()) return
    await play(there, 'brilliant')
    if (gone()) return
    setSays(text)
    if (at) {
      // The queen's taken, and it's mate.
      await wait(1700)
      if (gone()) return
      await play(32)
      if (gone()) return
      b.arrows([[NEXT[32], 'best']])
      await wait(650)
      if (gone()) return
      b.arrows([])
      await play(END)
    } else if (goOn) {
      await wait(4200)
      if (!gone()) void tell(1)
    }
  }
  const telling = useRef(tell)
  telling.current = tell

  useEffect(() => {
    board.current!.set(GAME[MOMENTS[0].ply - 1])
    const seen = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return
        seen.disconnect()
        if (!job.current) void telling.current(0, true)
      },
      { threshold: 0.7 },
    )
    seen.observe(el.current!)
    const jobs = job
    return () => {
      seen.disconnect()
      jobs.current = 0
    }
  }, [board, el])

  const [x, y] = cornerOf(GAME[ply].to!)
  const curve = OPERA_CHANCES.map((_, i) => `${i} ${graphY(i).toFixed(3)}`).join('L')
  return (
    <div className="gs-review">
      <div>
        <div ref={el} className="gs-board" role="img" aria-label="The same game, reviewed" />
        <div className="gs-graph">
          <svg viewBox={`0 0 ${END} 1`} preserveAspectRatio="none" aria-hidden>
            <path className="area" d={`M0 1L${curve}L${END} 1Z`} />
            <path className="line" d={`M${curve}`} vectorEffect="non-scaling-stroke" />
          </svg>
          <i style={{ left: `${(ply / END) * 100}%` }} />
          {MOMENTS.map((m, i) => (
            <button key={m.ply} aria-label={m.says} aria-pressed={i === moment} style={{ left: `${(m.ply / END) * 100}%`, top: `${graphY(m.ply) * 100}%` }} onClick={() => void tell(i)}>
              <ClassIcon cls="brilliant" size={28} />
            </button>
          ))}
        </div>
      </div>
      <div className="gs-side">
        <p className={`gs-says ${says ? 'on' : ''}`} aria-live="polite">
          {/* Both lines keep their room, so what's under the bubble never moves. */}
          {says}
        </p>
        <span className="gs-stand">
          <Face happy={!!says} look={[(x - 112) / 14, (y - 60) / 16]} />
        </span>
        <div className="gs-score">
          <span>
            Morphy<b>99.2</b>
          </span>
          <span className="black">
            Opponents<b>81.5</b>
          </span>
        </div>
        <div className="gs-steps">
          <button aria-label="Back" disabled={moment === 0} onClick={() => void tell(0)}>
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
          <button onClick={() => void tell(1)}>
            {moment ? 'Again' : 'Next'}
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  )
}

/** The puzzle's two moves of yours, and its positions before each. */
const ANSWERS = [
  ['f1', 'f8'],
  ['e5', 'f7'],
]

/** A puzzle you can solve right here, tapping a piece and then its square, with the puzzle pages' Hint. */
function PuzzleToTry() {
  const [el, board] = useShowBoard(PUZZLE)
  const [said, setSaid] = useState<{ text: string; happy?: boolean }>({ text: 'Your move. White to play.' })
  const [step, setStep] = useState(0)
  const [hinted, setHinted] = useState(false)
  const picked = useRef<string | null>(null)
  const busy = useRef(false)
  const here = PUZZLE.positions[step * 2]
  const over = step > 1

  useEffect(() => board.current!.set(PUZZLE.positions[0]), [board])

  const rest = () => {
    picked.current = null
    board.current?.set(here)
  }

  const move = async (from: string, to: string) => {
    const b = board.current!
    picked.current = null
    busy.current = true
    b.set(here)
    if (from === ANSWERS[step][0] && to === ANSWERS[step][1]) {
      await b.play(PUZZLE.positions[step * 2 + 1], 'best', { say: true })
      setHinted(false)
      if (step) {
        setSaid({ text: 'Checkmate! You found it.', happy: true })
        setStep(2)
      } else {
        setSaid({ text: 'Yes! Now finish it.', happy: true })
        await wait(900)
        await board.current?.play(PUZZLE.positions[2])
        setStep(1)
      }
    } else {
      const at = { ...here.at }
      const mover = Object.keys(at).find((id) => at[id] === from)!
      for (const id in at) if (at[id] === to) delete at[id]
      at[mover] = to
      await b.play({ at, from, to })
      setSaid({ text: 'Not that one. Try again.' })
      await wait(650)
      await board.current?.jump(here)
    }
    busy.current = false
  }

  const hint = () => {
    if (busy.current) return
    const [from, to] = ANSWERS[step]
    if (hinted) return void move(from, to)
    setHinted(true)
    picked.current = null
    board.current?.set(here, undefined, { marks: [[from, 'hint']] })
    setSaid({ text: step ? 'Your knight can end it.' : 'Start with your rook.' })
  }

  const tap = (x: number, y: number) => {
    if (busy.current || over) return
    const box = el.current!.getBoundingClientRect()
    const s = 'abcdefgh'[Math.floor(((x - box.left) / box.width) * 8)] + (8 - Math.floor(((y - box.top) / box.height) * 8))
    const legal = PUZZLE_MOVES[step]
    if (picked.current && legal[picked.current].includes(s)) return void move(picked.current, s)
    if (!legal[s]) return rest()
    picked.current = s
    const taken = Object.values(here.at)
    board.current?.set(here, undefined, { marks: [[s, 'lit'], ...legal[s].map((to): [string, 'take' | 'dot'] => [to, taken.includes(to) ? 'take' : 'dot'])] })
  }

  return (
    <div className="gs-side-board">
      <div className="gs-tell">
        <Face happy={said.happy} />
        <span aria-live="polite">{said.text}</span>
        {!over && (
          <span className="rp-go">
            <button className={`rp-morph ${hinted ? 'wide' : ''}`} onClick={hint}>
              <span className="rp-morph-from">
                <PuzzleIcon name="hint" />
                {hinted ? 'Show the move' : 'Hint'}
              </span>
            </button>
          </span>
        )}
      </div>
      <div ref={el} className="gs-board" role="img" aria-label="White to play: mate in two" onClick={(e) => tap(e.clientX, e.clientY)} />
    </div>
  )
}

/** Cassie at her eight levels, side by side: the one picked stands tallest and speaks, her button under her. */
function Cassies() {
  const [level, setLevel] = useState(3)
  const row = useRef<HTMLDivElement>(null)
  const bubble = useRef<HTMLParagraphElement>(null)
  const [place, setPlace] = useState<CSSProperties>({})

  // Over her head, and under her feet, as far as the row's ends let them.
  useEffect(() => {
    const fit = () => {
      const r = row.current
      const b = bubble.current
      if (!r || !b) return
      const grown = parseFloat(getComputedStyle(r).getPropertyValue('--grown'))
      const width = r.clientWidth
      const one = width / (LEVELS.length - 1 + grown)
      const middle = one * (level - 1) + (one * grown) / 2
      const keep = (w: number) => Math.max(0, Math.min(width - w, middle - w / 2))
      const left = keep(b.offsetWidth)
      setPlace({
        '--say-left': `${left}px`,
        '--say-tail': `${Math.max(20, Math.min(b.offsetWidth - 20, middle - left))}px`,
        '--say-down': `${Math.round(((cassieTop(level) - 2) * one * grown) / 100)}px`,
        '--go-left': `${keep(230)}px`,
      } as CSSProperties)
    }
    fit()
    void document.fonts.ready.then(fit)
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [level])

  const play = () => {
    saveSetup({ ...loadSetup(), level })
    navigate('/play/computer')
  }
  return (
    <section className="gs-cassies" style={place}>
      <h2>Play Cassie as she grows up</h2>
      <p>Eight levels, from her very first game to her best.</p>
      <div className="gs-talk">
        <p ref={bubble}>{LEVEL_LINES[level - 1][0]}</p>
      </div>
      <div className="gs-row" ref={row}>
        {LEVELS.map((l) => (
          <button key={l.level} aria-pressed={l.level === level} aria-label={`Level ${l.level}, rated ${l.rating}`} onClick={() => setLevel(l.level)}>
            <CassieStage level={l.level} close />
            <span>
              {l.level}
              <i> ({l.rating})</i>
            </span>
          </button>
        ))}
      </div>
      <div className="gs-under">
        <button className="gs-go" onClick={play}>
          Play level {level}
        </button>
      </div>
    </section>
  )
}

const CLOCKS: ['rapid' | 'classical', string, OnlineClock[]][] = [
  ['rapid', 'Rapid', ['10+0', '10+5', '15+10']],
  ['classical', 'Classical', ['30+0', '30+20']],
]

/** Play online's card: pick a time and you're on its page, set to it. */
function Online() {
  const pick = (clock: OnlineClock) => () => {
    saveOnlineSetup({ ...loadOnlineSetup(), clock })
    navigate('/play/online')
  }
  return (
    <div className="gs-tile gs-online">
      Play online
      <small>
        <LichessLogo />
        Powered by Lichess
      </small>
      {CLOCKS.map(([speed, name, clocks]) => (
        <div key={speed}>
          <span>
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d={SPEED_ICON[speed]} />
            </svg>
            {name}
          </span>
          {clocks.map((clock) => (
            <button key={clock} onClick={pick(clock)}>
              {timeText(clock)}
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}

/** A Bootcamp's people, their colours, and what each draws when the board is theirs. */
const PEOPLE: { name: string; color: string; arrows: string[] }[] = [
  { name: 'Asha', color: '#a5b9e8', arrows: ['d2d4'] },
  { name: 'Leo', color: '#8fe3b0', arrows: ['b2b4', 'b4c5'] },
  { name: 'Mia', color: '#e9b6fb', arrows: ['f3g5', 'g5f7'] },
  { name: 'Tom', color: '#ffd08a', arrows: ['d1b3', 'b3f7'] },
]

/** One board, passed round: whoever has it draws on it. */
function Together(): ReactNode {
  const [el, board] = useShowBoard(ITALIAN)
  const [who, setWho] = useState(2)
  useEffect(() => {
    board.current!.set({ at: ITALIAN.positions.at(-1)!.at })
    board.current!.arrows(PEOPLE[who].arrows.map((move) => [move, 'var(--draw-green)']))
  }, [board, who])
  return (
    <div className="gs-side-board">
      <div className="gs-seats">
        {PEOPLE.map(({ name, color }, i) => (
          <button key={name} aria-pressed={i === who} onClick={() => setWho(i)}>
            <i style={{ background: color }}>{name[0]}</i>
            {name}
          </button>
        ))}
      </div>
      <div ref={el} className="gs-board" role="img" aria-label="A shared board with arrows drawn on it" />
    </div>
  )
}
