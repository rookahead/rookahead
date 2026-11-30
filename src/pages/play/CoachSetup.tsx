// Before a game with the coach. The board shows what she does: an example from a real game plays on it, round and
// round, a move she'd stop you for, taken back, and the one you'd find instead. Beside it: what she stops you for,
// how well she plays, and your colour.
import type { DrawShape } from '@lichess-org/chessground/draw'
import type { Square } from 'chess.js'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Board } from '../../components/Board'
import { ClassIcon } from '../../components/ClassIcon'
import { CoachFace } from '../../components/CoachFace'
import { Link } from '../../components/Link'
import { NavIcon } from '../../components/NavIcons'
import type { MoveClass } from '../../lib/classify'
import { COACH_STOPS, COACH_STRENGTHS, type CoachSetup, type CoachStop } from '../../lib/coachPlay'
import { levelInfo } from '../../lib/levels'
import type { Settings } from '../../lib/settings'
import { usePresence } from '../puzzles/shared'
import { MainAction, SidePicker } from './parts'
import { StepSlider } from './StepSlider'

interface Step {
  fen: string
  lastMove: [Square, Square]
  title: string
  words: string
  verdict?: MoveClass
  shapes?: DrawShape[]
}

const BEFORE = { fen: '2kr1b1r/pppq3p/6p1/4pbB1/4N3/3P1Q1P/PPP2P1K/R3R3 b - - 1 18', lastMove: ['e3', 'g5'] as [Square, Square] }
/** 18…Re8 is a Mistake and 18…Be7 is Best, in the review of the game they're from. */
const EXAMPLE: Step[] = [
  { ...BEFORE, title: 'I’ll watch your moves.', words: '' },
  {
    fen: '2k1rb1r/pppq3p/6p1/4pbB1/4N3/3P1Q1P/PPP2P1K/R3R3 w - - 2 19',
    lastMove: ['d8', 'e8'],
    title: 'Careful!',
    words: 'My knight can go to f6 and fork your queen and rook.',
    verdict: 'mistake',
    shapes: [{ orig: 'e4', dest: 'f6', brush: 'red' }],
  },
  { ...BEFORE, title: 'Take it back.', words: 'My bishop attacks your rook. Can you block it?' },
  { fen: '2kr3r/pppqb2p/6p1/4pbB1/4N3/3P1Q1P/PPP2P1K/R3R3 w - - 2 19', lastMove: ['f8', 'e7'], title: 'That’s it!', words: 'It blocks my bishop and attacks it too.', verdict: 'best' },
]
/** How long each step stays, ms: the first has little to read. */
const STEP_MS = [2200, 3600, 3400, 3600]
const NO_SHAPES: DrawShape[] = []
const noMove = () => {}

/** The step on show. Held on the stop with reduced motion, and still while Play isn't the page showing. */
function useExample(active: boolean): number {
  const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const [step, setStep] = useState(still ? 1 : 0)
  useEffect(() => {
    if (still || !active) return
    const timer = setTimeout(() => setStep((s) => (s + 1) % EXAMPLE.length), STEP_MS[step])
    return () => clearTimeout(timer)
  }, [step, still, active])
  return step
}

interface Props {
  setup: CoachSetup
  onChange: (setup: CoachSetup) => void
  onStart: () => void
  /** Board settings, as a round button. */
  nut: ReactNode
  settings: Settings
  phone: boolean
  active: boolean
}

export function CoachSetupView({ setup, onChange, onStart, nut, settings, phone, active }: Props) {
  const step = useExample(active)
  const { fen, lastMove, title, words, verdict, shapes } = EXAMPLE[step]
  const picked = Math.max(0, COACH_STRENGTHS.findIndex((s) => s.level === setup.level))
  const strength = (i: number) => `${COACH_STRENGTHS[i].name} (${levelInfo(COACH_STRENGTHS[i].level).rating})`
  const choices = (
    <div className="play-setup-in coach-setup">
      <div className="play-field">
        <h3 id="coach-stop">Stop me for</h3>
        <StopPicker value={setup.stop} onPick={(stop) => onChange({ ...setup, stop })} />
      </div>
      <div className="play-field">
        <h3 className="play-readout">
          Coach strength
          <span>{strength(picked)}</span>
        </h3>
        <StepSlider label="Coach strength" steps={COACH_STRENGTHS.map((_, i) => strength(i))} value={picked} onPick={(i) => onChange({ ...setup, level: COACH_STRENGTHS[i].level })} />
      </div>
      <div className="play-field">
        <h3>You play</h3>
        <SidePicker value={setup.color} onPick={(color) => onChange({ ...setup, color })} />
      </div>
    </div>
  )
  const says = (
    <div className="player-bar coach-says">
      <span className="player-face" aria-hidden>
        <CoachFace happy={verdict === 'best'} moodKey={String(step)} wary={verdict === 'mistake'} />
      </span>
      {/* Not announced as it changes: it goes round for as long as the page is open. */}
      <p>
        <strong>{title}</strong> {words}
      </p>
    </div>
  )

  return (
    <main className="play-layout play-new">
      <section className="play-board">
        {says}
        <Board
          fen={fen}
          orientation="black"
          lastMove={lastMove}
          shapes={shapes ?? NO_SHAPES}
          annotation={verdict}
          theme={settings.boardTheme}
          coordinates={settings.coordinates}
          onMove={noMove}
          viewOnly
        />
        {/* Where your bar will be, so the board doesn't move as the game starts. */}
        {!phone && <div className="player-bar" aria-hidden />}
      </section>
      <aside className="panel play-panel">
        <div className={`an ${phone ? 'coach-phone' : ''}`}>
          {!phone && (
            <div className="an-top">
              <Link to="/play" className="icon-btn rp-round an-back" aria-label="Back to the ways to play" title="Back to the ways to play">
                <NavIcon name="back" />
              </Link>
              <h1 className="sr-only">Coach</h1>
              <span className="an-end" />
              {nut}
            </div>
          )}
          {!phone && (
            <div className="rv-start">
              <MainAction label="Start game" onClick={onStart} />
            </div>
          )}
          <div className="an-cards">
            <section className="an-card play-setup coach-choices">{choices}</section>
          </div>
          {phone && (
            <div className="rv-start">
              <MainAction label="Start game" onClick={onStart} />
            </div>
          )}
        </div>
      </aside>
    </main>
  )
}

const Marks = ({ marks }: { marks: MoveClass[] }) => (
  <span className="coach-marks" aria-hidden>
    {marks.map((cls) => (
      <ClassIcon key={cls} cls={cls} size={24} />
    ))}
  </span>
)

/** A little longer than the list takes to roll up (index.css, coach-stop-out). */
const ROLL_UP_MS = 160

/** What she stops you for: a dropdown, shut until it's opened. Each choice shows the verdicts it names. */
function StopPicker({ value, onPick }: { value: CoachStop; onPick: (stop: CoachStop) => void }) {
  const [open, setOpen] = useState(false)
  // Shut, the list stays a moment to roll back up.
  const listed = usePresence(open, ROLL_UP_MS)
  const root = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const id = useId()
  const at = Math.max(0, COACH_STOPS.findIndex((s) => s.value === value))
  const picked = COACH_STOPS[at]

  useEffect(() => {
    if (!open) return
    list.current?.querySelectorAll<HTMLButtonElement>('button')[at]?.focus({ preventScroll: true })
    const away = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
    // Focus goes to the one picked as it opens.
  }, [open])

  const shut = () => {
    setOpen(false)
    button.current?.focus({ preventScroll: true })
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (!open) return
    if (e.key === 'Escape') shut()
    else if (e.key === 'Tab') return setOpen(false)
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const options = [...(list.current?.querySelectorAll('button') ?? [])]
      const now = options.indexOf(document.activeElement as HTMLButtonElement)
      options[(now + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length]?.focus({ preventScroll: true })
    } else return
    e.preventDefault()
    e.stopPropagation()
  }

  return (
    <div ref={root} className={`coach-stop ${open ? 'open' : ''}`} onKeyDown={onKeyDown}>
      <button ref={button} id={id} className="coach-stop-now" aria-haspopup="listbox" aria-expanded={open} aria-labelledby={`coach-stop ${id}`} onClick={() => setOpen(!open)}>
        <Marks marks={picked.marks} />
        {picked.label}
        <svg className="line-icon" viewBox="0 0 24 24" aria-hidden>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {listed && (
        <div ref={list} className={`coach-stop-list ${open ? '' : 'leaving'}`} inert={!open} role="listbox" aria-labelledby="coach-stop">
          {COACH_STOPS.map((s) => (
            <button
              key={s.value}
              role="option"
              aria-selected={s.value === value}
              className={s.value === value ? 'on' : ''}
              onClick={() => {
                onPick(s.value)
                shut()
              }}
            >
              <Marks marks={s.marks} />
              {s.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
