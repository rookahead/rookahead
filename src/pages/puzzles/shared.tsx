// Pieces the puzzle modes share: the layout, the solving hook, the rook's line, move navigation, streaks.
import { DEFAULT_POSITION } from 'chess.js'
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Board } from '../../components/Board'
import { NavIcon, SolidIcon } from '../../components/NavIcons'
import { Flame } from '../../components/PuzzleIcons'
import { COACH_EYE_Y, COACH_EYES, COACH_HEAD, RookCoach } from '../../components/RookCoach'
import { useMoveSounds } from '../../hooks/useMoveSounds'
import { LEFT_ALONE_MS, useAwake } from '../../lib/awake'
import type { RookMood } from '../../lib/coach'
import { formatScore, type Color } from '../../lib/evaluation'
import { puzzleSession } from '../../lib/puzzleAnalysis'
import { revealSolution, startSolve, tryMove, type Puzzle } from '../../lib/puzzles'
import type { PuzzleProgress } from '../../lib/puzzleStore'
import { navigate } from '../../lib/router'
import { writeSession } from '../../lib/session'
import type { Settings } from '../../lib/settings'
import { addLine, createTree, mainline, ROOT_ID, type GameTree } from '../../lib/tree'
import type { Score } from '../../lib/uci'

export type Update = (change: (p: PuzzleProgress) => PuzzleProgress) => void

export interface ViewProps {
  progress: PuzzleProgress
  update: Update
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => void
  /** Phones: a place in the page bar for the mode's own button. */
  headerSlot?: HTMLElement | null
  onOpenAnalysis: () => void
}

export const sideName = (c: Color) => (c === 'white' ? 'White' : 'Black')
export const toMove = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })

/** "mate in 2 for White", or the eval ("+1.20"). Expects a White-POV score. */
export function evalText(score: Score): string {
  if (score.type !== 'mate' || score.value === 0) return formatScore(score)
  return `mate in ${Math.abs(score.value)} for ${score.value > 0 ? 'White' : 'Black'}`
}

/** The positions along a line of moves (start included) and its tree, for the board and the sounds. */
export function walk(fen: string, moves: string[]): { fens: string[]; tree: GameTree } {
  const { tree } = addLine(createTree(fen), ROOT_ID, moves)
  return { fens: mainline(tree).map((n) => n.fen), tree }
}

/** Opens a puzzle in Analysis: its start position with the moves played so far. */
export function analysePuzzle(puzzle: Puzzle, played: string[], onOpenAnalysis: () => void) {
  // `from`: Analysis's back arrow returns to this puzzle page (Sprint's results come back with it).
  writeSession({ ...puzzleSession(puzzle, played), from: location.pathname })
  onOpenAnalysis()
}

/**
 * Focus (desktop): the sidebar steps aside, and so do the coach and the rows over and under the board, which takes the
 * window's height. Remembered for the next visit, and the same on every puzzle page; Play's focus is its own.
 */
const FOCUS_KEY = 'rookahead.puzzleFocus'
const focusListeners = new Set<() => void>()
let focusOn = (() => {
  try {
    return localStorage.getItem(FOCUS_KEY) === '1'
  } catch {
    return false
  }
})()

export function togglePuzzleFocus() {
  focusOn = !focusOn
  try {
    if (focusOn) localStorage.setItem(FOCUS_KEY, '1')
    else localStorage.removeItem(FOCUS_KEY)
  } catch {
    // Storage unavailable: not remembered.
  }
  focusListeners.forEach((l) => l())
}

/** Whether this puzzle page is in focus (never on a phone); Escape leaves it, once any menu open is closed. */
export function usePuzzleFocus(phone: boolean): boolean {
  const on = useSyncExternalStore(
    (l) => {
      focusListeners.add(l)
      return () => focusListeners.delete(l)
    },
    () => focusOn,
  )
  const focused = on && !phone
  useEffect(() => {
    if (!focused) return
    const root = document.documentElement
    root.dataset.focus = ''
    // Heard first (capturing), before a menu's own Escape closes it: with a menu open, Escape is only for the menu.
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !document.querySelector('.rp-menu:not(.leaving), dialog[open]') && togglePuzzleFocus()
    window.addEventListener('keydown', esc, true)
    return () => {
      delete root.dataset.focus
      window.removeEventListener('keydown', esc, true)
    }
  }, [focused])
  return focused
}

/** Puzzle settings, where they open a window (the nut is for the settings themselves): two sliders, whose knobs slide across as it opens. */
export const Sliders = () => (
  <svg className="rp-sliders" viewBox="0 0 24 24" aria-hidden>
    <path d="M2.6 7.2H21.4M2.6 16.8H21.4" />
    <rect x="11" y="3.8" width="6.8" height="6.8" rx="2" />
    <rect x="6.2" y="13.4" width="6.8" height="6.8" rx="2" />
  </svg>
)

/** The settings button, with Focus behind it: pointing at it slides Focus out to its left. */
export function GearFan({ focused, children }: { focused: boolean; children: ReactNode }) {
  const label = focused ? 'Leave focus (Esc)' : 'Focus: a bigger board, nothing else around it'
  return (
    <span className="rp-fan">
      <button className="icon-btn rp-round rp-fan-item" onClick={togglePuzzleFocus} aria-pressed={focused} aria-label={focused ? 'Leave focus' : 'Focus'} title={label}>
        <SolidIcon name={focused ? 'unfocus' : 'focus'} />
      </button>
      {children}
    </span>
  )
}

/** Focus where there's no settings button to keep it behind (a Sprint run): across from the arrows and round like them, as Play it out is; pointed at, it opens to its word. */
export function FocusButton({ focused }: { focused: boolean }) {
  const label = focused ? 'Leave focus' : 'Focus'
  return (
    <button className="rp-cassie rp-focus-btn" onClick={togglePuzzleFocus} aria-pressed={focused} aria-label={label} title={focused ? 'Esc leaves it too' : 'A bigger board, nothing else around it'}>
      <span className="rp-cassie-key">
        <SolidIcon name={focused ? 'unfocus' : 'focus'} />
        <span className="rp-cassie-words">
          <span>{label}</span>
        </span>
      </span>
    </button>
  )
}

/** Focus's way out, in the window's corner (as on Play). */
export function FocusClose() {
  return (
    <button className="icon-btn rp-round play-focus-close" onClick={togglePuzzleFocus} aria-label="Leave focus" title="Leave focus (Esc)">
      <SolidIcon name="close" />
    </button>
  )
}

/**
 * The puzzle Rated (or a theme) left for Analysis or Play it out: coming back finds it again, the counted one on its
 * solution and a past one played again from its start, instead of the next puzzle. Read once, on the way back.
 */
export const LEFT_KEY = 'rookahead.ratedLeft.v1'

export interface LeftPuzzle {
  line: string
  replay: boolean
  theme: string | null
}

/** A past puzzle (Puzzle history), played again on Rated's board: it doesn't count; Next goes back to your puzzles. */
export function replayPuzzle(line: string) {
  try {
    sessionStorage.setItem(LEFT_KEY, JSON.stringify({ line, replay: true, theme: null } satisfies LeftPuzzle))
  } catch {
    // Storage unavailable: Rated opens on your next puzzle instead.
  }
  navigate('/puzzles/rated')
}

/** The puzzle piece as a line, for the page's heading. */
export const PUZZLES_ICON = 'M10 3h4v3a2 2 0 1 0 4 0V3h3v7h-3a2 2 0 1 0 0 4h3v7h-7v-3a2 2 0 1 0-4 0v3H3v-7h3a2 2 0 1 0 0-4H3V3z'

/**
 * Board on the left, panel on the right; `below` sits under the board, `above` over it. On desktop the panel
 * opens with `head`, the page's name (the page has no bar of its own there, so the board gets the height); a `bare`
 * panel has no card, and its children place `head` themselves.
 */
export function PuzzleLayout(props: { board: ReactNode; head: ReactNode; above?: ReactNode; below?: ReactNode; bare?: boolean; className?: string; children: ReactNode }) {
  const { board, head, above, below, bare, className = '', children } = props
  return (
    <main className={`play-layout puzzle-layout ${className}`}>
      <section className="play-board">
        {above && <div className="puzzle-above">{above}</div>}
        {board}
        <div className="puzzle-below">{below}</div>
      </section>
      {/* `bare`: no card; the column's parts sit straight on the page (Rated). */}
      <aside className="panel play-panel">
        {bare ? (
          children
        ) : (
          <div className="panel-card">
            {head}
            {children}
          </div>
        )}
      </aside>
    </main>
  )
}

/** No pieces, for a board waiting on a puzzle: its position then appears on a bare board instead of replacing the starting one. */
const NO_PIECES = '8/8/8/8/8/8/8/8 w - - 0 1'

/** A locked board in the starting position, or `bare` (no pieces) while a puzzle loads. */
export function EmptyBoard({ settings, bare = false }: { settings: Settings; bare?: boolean }) {
  return <Board fen={bare ? NO_PIECES : DEFAULT_POSITION} orientation="white" shapes={[]} theme={settings.boardTheme} coordinates={settings.coordinates} onMove={() => {}} locked />
}

/** turn: whose move (a dot in that side's colour); good/bad: a tick or a cross; plain: no mark. */
export type Tone = 'turn' | 'good' | 'bad' | 'plain'

export const clockFace = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

/** The rook and what it says: whose move it is or how the last one went, then one line. */
export function PuzzleCoach({ tone, label, line, color, mood, moodKey }: { tone: Tone; label: string; line: string; color: Color; mood: RookMood; moodKey: string }) {
  return (
    <div className="puzzle-coach" role="status">
      <span className="puzzle-coach-rook">
        <RookCoach mood={mood} moodKey={moodKey} />
      </span>
      <span className="puzzle-say">
        <span className={`puzzle-who ${tone}`}>
          {tone === 'plain' ? null : tone === 'turn' ? (
            <i className={`puzzle-side ${color}`} aria-hidden />
          ) : (
            <svg className="line-icon" viewBox="0 0 24 24" aria-hidden>
              <path d={tone === 'good' ? 'M5 12.5l4.5 4.5L19 7.5' : 'M6.5 6.5l11 11M17.5 6.5l-11 11'} />
            </svg>
          )}
          {label}
        </span>
        <strong className="puzzle-line">{line}</strong>
      </span>
    </div>
  )
}

/** A flame and the number of days in a row with a puzzle solved. */
export function DayStreak({ days }: { days: number }) {
  return (
    <span className={`day-streak ${days ? 'lit' : ''}`} title={days ? `${days}-day puzzle streak` : 'Solve a puzzle today to start a streak'}>
      <Flame size={16} lit={days > 0} />
      <strong key={days}>{days}</strong>
      <span>{days === 1 ? 'day' : 'days'}</span>
    </span>
  )
}

export type Step = 'first' | 'prev' | 'next' | 'last'

/** Arrow keys step through the moves on show; F flips the board. */
export function useStepKeys(step: (to: Step) => void, flip: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select, dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return
      const actions: Record<string, () => void> = {
        ArrowLeft: () => step('prev'),
        ArrowRight: () => step('next'),
        ArrowUp: () => step('first'),
        Home: () => step('first'),
        ArrowDown: () => step('last'),
        End: () => step('last'),
        f: flip,
      }
      const action = actions[e.key]
      if (action) {
        e.preventDefault()
        action()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [step, flip])
}

export interface SolveTiming {
  /** Before the opponent's set-up move. */
  first: number
  /** Before each reply. */
  reply: number
  /** How long a wrong move stays on the board. */
  wrong: number
}

export const CALM: SolveTiming = { first: 600, reply: 350, wrong: 700 }

/**
 * Solving a Lichess puzzle on the board: the set-up move plays itself after a pause, then your moves
 * and the replies. A wrong move shows for a moment, then goes back. Step back through what's been played.
 * A new puzzle starts afresh in place (the board stays mounted, so nothing flashes between puzzles).
 */
export function usePuzzleSolve(puzzle: Puzzle, volume: number, timing: SolveTiming = CALM, finished = false) {
  // `finished`: done before (today's daily, say): it opens on its solution, all of it on the board.
  const [solve, setSolve] = useState(() => (finished ? revealSolution(puzzle, startSolve(puzzle)) : startSolve(puzzle)))
  // How many of the played moves are on the board: the opponent's appear after a pause.
  const [visible, setVisible] = useState(() => (finished ? puzzle.moves.length : 0))
  const [wrong, setWrong] = useState<string | null>(null)
  const [lastResult, setLastResult] = useState<'correct' | 'wrong' | null>(null)
  const [viewPly, setViewPly] = useState<number | null>(null)
  const [puzzleId, setPuzzleId] = useState(puzzle.id)
  useAwake(true, LEFT_ALONE_MS)
  if (puzzleId !== puzzle.id) {
    setPuzzleId(puzzle.id)
    setSolve(startSolve(puzzle))
    setVisible(0)
    setWrong(null)
    setLastResult(null)
    setViewPly(null)
  }

  useEffect(() => {
    if (visible >= solve.played.length || wrong) return
    const t = setTimeout(() => setVisible((v) => v + 1), visible === 0 ? timing.first : solve.revealed ? 550 : timing.reply)
    return () => clearTimeout(t)
  }, [visible, solve, wrong, timing])

  useEffect(() => {
    if (!wrong) return
    const t = setTimeout(() => setWrong(null), timing.wrong)
    return () => clearTimeout(t)
  }, [wrong, timing])

  const shownMoves = useMemo(() => [...solve.played.slice(0, visible), ...(wrong ? [wrong] : [])], [solve.played, visible, wrong])
  const { fens, tree } = useMemo(() => walk(puzzle.fen, shownMoves), [puzzle.fen, shownMoves])
  const lastPly = fens.length - 1
  const ply = viewPly ?? lastPly
  const node = mainline(tree)[ply]
  const settled = visible === solve.played.length
  const over = solve.solved || solve.revealed
  const yourTurn = !over && !wrong && viewPly === null && settled
  useMoveSounds(tree, node, volume, false)

  const step = useCallback(
    (to: Step) => {
      if (wrong) return
      const target = to === 'first' ? 0 : to === 'last' ? lastPly : to === 'prev' ? ply - 1 : ply + 1
      setViewPly(target >= lastPly ? null : Math.max(0, target))
    },
    [wrong, lastPly, ply],
  )

  /** Your move: the result, or null when it isn't your turn. */
  const play = (uci: string) => {
    if (!yourTurn) return null
    const r = tryMove(puzzle, solve, uci)
    setLastResult(r.result === 'wrong' ? 'wrong' : 'correct')
    setSolve(r.state)
    if (r.result === 'wrong') setWrong(uci)
    else setVisible(solve.played.length + 1)
    return r.result
  }

  const reveal = () => {
    setViewPly(null)
    setSolve(revealSolution(puzzle, solve))
  }

  /** The solution's next move, played for you: the result, or null when it isn't your turn. The puzzle is a miss from here. */
  const show = () => {
    if (!yourTurn) return null
    const r = tryMove(puzzle, solve, puzzle.moves[solve.played.length])
    // Not your find: it gets no tick.
    setLastResult(null)
    setSolve({ ...r.state, failed: true })
    setVisible(solve.played.length + 1)
    return r.result
  }

  /** The same puzzle again, from its first move. */
  const restart = () => {
    setSolve(startSolve(puzzle))
    setVisible(0)
    setWrong(null)
    setLastResult(null)
    setViewPly(null)
  }

  // The last move on the board is yours, and right.
  const yourMoveLast = viewPly === null && shownMoves.length % 2 === 0 && shownMoves.length > 0
  const found = !wrong && yourMoveLast && lastResult === 'correct' && !solve.revealed

  return { solve, node, ply, lastPly, viewing: viewPly !== null, settled, over, wrong, lastResult, yourTurn, found, step, play, reveal, show, restart }
}

/** Chessground's last-move pair for a node. */
export const lastMoveOf = (node: { from?: string; to?: string }) => (node.from && node.to ? ([node.from, node.to] as [never, never]) : undefined)

/** Whether something that animates out is still on screen: true while `open`, and for `ms` after it closes. */
export function usePresence(open: boolean, ms: number): boolean {
  const [shown, setShown] = useState(open)
  if (open && !shown) setShown(true)
  useEffect(() => {
    if (open || !shown) return
    const t = setTimeout(() => setShown(false), ms)
    return () => clearTimeout(t)
  }, [open, shown, ms])
  return open || shown
}

/** A short menu opening out of its button (an opening's lines): it closes on a click outside it or Escape. */
export function SettingsMenu({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      const t = e.target as Element
      if (!box.current?.contains(t) && !t.closest(`[aria-label="${label}"]`)) onClose()
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open, onClose, label])
  return (
    // Closing, it stays a moment to shrink back into its button.
    <div ref={box} className={`rp-menu ${open ? '' : 'leaving'}`} role="dialog" aria-label={label} inert={!open}>
      {children}
    </div>
  )
}

/** Where the phone's arrows were left: how far across the screen and down it, 0 to 1 (so it holds on any screen). */
const ARROWS_KEY = 'rookahead.arrows.v1'
type Spot = { x: number; y: number }
const within = (n: number) => Math.min(1, Math.max(0, n))

function loadSpot(): Spot | null {
  try {
    const s = JSON.parse(localStorage.getItem(ARROWS_KEY) ?? 'null') as Spot | null
    return s && Number.isFinite(s.x) && Number.isFinite(s.y) ? { x: within(s.x), y: within(s.y) } : null
  } catch {
    return null
  }
}

/**
 * Rated's arrows on a phone: one round button floating over the page. Drag it anywhere and it stays there, also next
 * time; a tap opens it into both arrows, towards the middle of the screen, and a press anywhere else shuts it.
 */
export function FloatingArrows({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<'left' | 'right' | null>(null)
  const [spot, setSpot] = useState(loadSpot)
  const box = useRef<HTMLSpanElement>(null)
  const drag = useRef<{ dx: number; dy: number; x: number; y: number; moved: boolean; spot?: Spot } | null>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Element) && setOpen(null)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null)
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  const down = (e: React.PointerEvent) => {
    if (e.button) return
    const r = box.current!.getBoundingClientRect()
    drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top, x: e.clientX, y: e.clientY, moved: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || !e.buttons) return
    // A finger's tap wobbles a little: that's still a tap.
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return
    d.moved = true
    // The corners it can reach (index.css keeps it off the edges, the status bar and the home bar).
    const el = box.current!
    const css = getComputedStyle(el)
    const [top, right, bottom, left] = ['Top', 'Right', 'Bottom', 'Left'].map((k) => parseFloat(css[`scrollMargin${k}` as 'scrollMarginTop']) || 0)
    const x = within((e.clientX - d.dx - left) / (document.documentElement.clientWidth - el.offsetWidth - left - right))
    const y = within((e.clientY - d.dy - top) / (window.innerHeight - el.offsetHeight - top - bottom))
    d.spot = { x, y }
    setSpot(d.spot)
  }
  const expand = () => {
    const r = box.current!.getBoundingClientRect()
    setOpen(r.left + r.width / 2 < document.documentElement.clientWidth / 2 ? 'right' : 'left')
  }
  // Lifting the finger opens it, not the click: Chrome sends none for a tap soon after a drag. Only the keyboard's click
  // (detail 0) does.
  const up = (e: React.PointerEvent) => {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (!d.moved && e.type === 'pointerup') expand()
    if (!d.spot) return
    try {
      localStorage.setItem(ARROWS_KEY, JSON.stringify(d.spot))
    } catch {
      // Not kept for next time, then.
    }
  }
  return (
    <span ref={box} className={`rp-float ${spot ? 'placed' : ''}`} style={spot ? ({ '--x': spot.x, '--y': spot.y } as React.CSSProperties) : undefined}>
      <span className={`rp-float-pill ${open ? `open to-${open}` : ''}`}>
        <button className="rp-float-key" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={(e) => e.detail === 0 && expand()} aria-expanded={open !== null} aria-label="Move arrows" inert={open !== null}>
          <NavIcon name="steps" />
        </button>
        <span className="rp-float-steps" inert={open === null}>
          {children}
        </span>
      </span>
    </span>
  )
}

/** A choice in a settings window, all of it on show: buttons as the modes are. */
export function Picks<T extends string | number>({ label, value, options, onPick }: { label: string; value: T; options: (readonly [T, string])[]; onPick: (v: T) => void }) {
  return (
    <div className="sp-set">
      <h3>{label}</h3>
      <div className="play-picks" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }} role="radiogroup" aria-label={label}>
        {options.map(([v, name]) => (
          <button key={v} role="radio" aria-checked={v === value} className={`play-pick ${v === value ? 'on' : ''}`} onClick={() => onPick(v)}>
            {name}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Coach hint: whether the coach says what there is to win ("Find the move that wins a rook."). One setting for Rated and Daily. */
export function CoachHintSwitch({ progress, update }: { progress: PuzzleProgress; update: Update }) {
  return (
    <label className="pref-row">
      <span>Coach hint</span>
      <span className="switch">
        <input type="checkbox" checked={progress.prefs.coachHint} onChange={(e) => update((p) => ({ ...p, prefs: { ...p.prefs, coachHint: e.target.checked } }))} />
        <span className="switch-track" />
      </span>
    </label>
  )
}

/** Piece animations: the solving piece rocks, a mated king falls. For Rated and Daily; `off` while Jump to next puzzle leaves no time for them. */
export function AnimationsSwitch({ progress, update, off = false }: { progress: PuzzleProgress; update: Update; off?: boolean }) {
  return (
    <label className={`pref-row ${off ? 'off' : ''}`} title={off ? 'Off while Jump to next puzzle is on' : undefined}>
      <span>Piece animations</span>
      <span className="switch">
        <input type="checkbox" disabled={off} checked={!off && progress.prefs.animations} onChange={(e) => update((p) => ({ ...p, prefs: { ...p.prefs, animations: e.target.checked } }))} />
        <span className="switch-track" />
      </span>
    </label>
  )
}

/** Cassie, the computer you play on against: the coach's head, solid, its eyes cut out. */
export function CassieFace() {
  const mask = `cassie-${useId().replace(/[^\w-]/g, '')}`
  return (
    <svg viewBox="12 6 96 96" aria-hidden>
      <mask id={mask} maskUnits="userSpaceOnUse" x={12} y={6} width={96} height={96}>
        <rect x={12} y={6} width={96} height={96} fill="#fff" />
        {COACH_EYES.map((x) => (
          <ellipse key={x} cx={x} cy={COACH_EYE_Y} rx={8} ry={11} fill="#000" />
        ))}
      </mask>
      <path d={COACH_HEAD} mask={`url(#${mask})`} />
    </svg>
  )
}
