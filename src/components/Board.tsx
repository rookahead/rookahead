import { Chessground } from '@lichess-org/chessground'
import type { Api } from '@lichess-org/chessground/api'
import type { DrawShape } from '@lichess-org/chessground/draw'
import type { Key } from '@lichess-org/chessground/types'
import { Chess, SQUARES, type Square } from 'chess.js'
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Color } from '../lib/evaluation'
import { useBoardPrefs } from '../lib/boardPrefs'
import { ANIMATION_MS, LAST_MOVE_COLORS, withStrength, type BoardTheme, type LastMoveColor, type Palette } from '../lib/settings'
import { arrowsSvg, type Arrow, type ArrowKind } from '../lib/boardArrows'
import { CLASS_INFO, type MoveClass } from '../lib/classify'
import type { EndKind, EndMark } from '../lib/gameEnd'
import { freshBounds } from '../lib/freshBounds'
import { BUMP, BUMP_MS, CONTACT_MS, FLIGHT, TAKEN, TAKEN_MS, flightOf, followFlight, type Spot } from '../lib/legendaryFlight'
import { mateSquares } from '../lib/mateSquares'
import { BOARD_SETTLE, boardResizing } from '../lib/pixelGrid'
import { hushMove, playLegendary, playSound, readyLegendary } from '../lib/sound'
import { ClassIcon, ClassMark } from './ClassIcon'
import { EndChip, MorphChip } from './EndIcon'
import { WrongMark } from './PuzzleIcons'
import { PieceIcon } from './PieceIcon'

export interface BoardColors {
  light: string
  dark: string
  label: string
  lastMove?: string
}

/** What each brush a page picks says as an arrow (lib/boardArrows.ts); the rings keep their colours. */
const SAYS: Record<string, ArrowKind> = { best: 'best', suggest: 'best', alt: 'alt', red: 'threat', yellow: 'var(--draw-yellow)' }
const RINGS: Record<string, ArrowKind> = { suggest: '#5fbf5a', red: 'threat' }

export const BOARD_THEMES: Record<Exclude<BoardTheme, 'theme'>, BoardColors> = {
  graphite: { light: '#d9dce1', dark: '#8e96a1', label: 'Graphite', lastMove: 'rgba(255, 214, 102, 0.55)' },
  iris: { light: '#d3cff3', dark: '#7d70dc', label: 'Iris', lastMove: 'rgba(238, 150, 232, 0.62)' },
  green: { light: '#ebecd0', dark: '#739552', label: 'Green' },
  brown: { light: '#f0d9b5', dark: '#b58863', label: 'Brown' },
  blue: { light: '#dee3e6', dark: '#8ca2ad', label: 'Blue' },
  slate: { light: '#c9cfd8', dark: '#6b7a8f', label: 'Slate' },
}

/** The Theme board for each colour theme: its seed colour's hue at tone 90 and 60 (Material's HCT, as index.css's
 * --t-* tones). Gold's last move goes yellow-green, as plain yellow would vanish on its squares. Indigo's is the Iris board, whose violets suit it better. */
const THEME_BOARDS: Record<Palette, BoardColors> = {
  gold: { light: '#f8dfbb', dark: '#b38a43', label: 'Theme', lastMove: 'rgba(214, 210, 0, 0.6)' },
  sky: { light: '#d1e5f4', dark: '#5e97b8', label: 'Theme', lastMove: 'rgba(255, 214, 102, 0.62)' },
  indigo: { light: '#d3cff3', dark: '#7d70dc', label: 'Theme', lastMove: 'rgba(238, 150, 232, 0.62)' },
  coral: { light: '#ffdad2', dark: '#c97d6a', label: 'Theme', lastMove: 'rgba(255, 214, 102, 0.62)' },
  forest: { light: '#cfe9d9', dark: '#5d9d7f', label: 'Theme', lastMove: 'rgba(255, 214, 102, 0.62)' },
  // The app's own board: soft mid-tone squares (no near-white, easy on the eyes), in the palette's blue.
  cobalt: { light: '#a5b9e8', dark: '#3c6bd7', label: 'Theme', lastMove: 'rgba(18, 174, 219, 0.85)' },
  klein: { light: '#c4d1f5', dark: '#4863d2', label: 'Theme', lastMove: 'rgba(255, 214, 102, 0.62)' },
  mint: { light: '#dff0e5', dark: '#6fae8c', label: 'Theme', lastMove: 'rgba(255, 214, 102, 0.62)' },
  lime: { light: '#e3efc9', dark: '#86a356', label: 'Theme', lastMove: 'rgba(255, 214, 102, 0.62)' },
  ivory: { light: '#e2e2e2', dark: '#919191', label: 'Theme', lastMove: 'rgba(255, 214, 102, 0.55)' },
}

/** A board's colours; the Theme board's follow your colour theme. */
/** The last move's tint: your choice of colour, else the board's own, else yellow. */
export function lastMoveTint(choice: LastMoveColor | undefined, colors: BoardColors, custom?: string, strength?: number | null): string {
  const tint = (choice === 'custom' ? custom : choice && LAST_MOVE_COLORS[choice]?.color) ?? colors.lastMove ?? 'rgba(255, 255, 51, 0.42)'
  return strength == null ? tint : withStrength(tint, strength)
}

export function boardColors(theme: BoardTheme, palette: Palette): BoardColors {
  return theme === 'theme' ? THEME_BOARDS[palette] : BOARD_THEMES[theme]
}

/** Light squares so pale that white needs an edge to show on them. */
function paleBoard(light: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => (parseInt(light.slice(i, i + 2), 16) / 255) ** 2.2)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55
}

/** A threat that would be mate, were it their move. */
function mates(fen: string, from: Square, to: Square): boolean {
  const chess = new Chess(fen, { skipValidation: true })
  const side = chess.get(from)?.color
  if (!side) return false
  if (side !== chess.turn()) {
    const [pieces, , castling, , half, full] = fen.split(' ')
    chess.load([pieces, side, castling, '-', half, full].join(' '), { skipValidation: true })
  }
  return chess.moves({ square: from, verbose: true }).some((m) => m.to === to && m.san.endsWith('#'))
}

export function boardImage(light: string, dark: string) {
  let rects = ''
  for (let r = 0; r < 8; r++)
    for (let f = 0; f < 8; f++) if ((r + f) % 2 === 1) rects += `<rect x="${f}" y="${r}" width="1" height="1"/>`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" shape-rendering="crispEdges"><rect width="8" height="8" fill="${light}"/><g fill="${dark}">${rects}</g></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

interface Props {
  fen: string
  orientation: Color
  lastMove?: [Square, Square]
  shapes: DrawShape[]
  theme: BoardTheme
  coordinates: boolean
  onMove: (move: { from: string; to: string; promotion?: string }) => void
  /** Classification of the move that led here: a badge on its square (the squares keep the last move's colour). */
  annotation?: MoveClass
  /** No moving pieces, ever (the embed viewer). Fixed for the board's lifetime: Chessground only reads it when it builds the board. */
  viewOnly?: boolean
  /** No moving pieces right now (e.g. looking back through a game); unlike viewOnly, this can change at any time. */
  locked?: boolean
  /** Your colour, against the computer: while it's thinking you can pick up a piece and queue one move, played the
   * moment it's your turn (if it's still legal). */
  premove?: Color
  /** A pawn reaching the last rank becomes a queen without asking; holding Alt as it lands asks after all. */
  autoQueen?: boolean
  /** The last move is wrong for the puzzle: a ✗ badge on its square. */
  wrong?: boolean
  /** What solving the puzzle earned ("+12"): the square the piece left fills with green and shows it, then drains. */
  gain?: string
  /** A word or two about the solve ("Puzzle solved"), on a label beside that square. */
  gainWords?: string
  /** The points leave that square (where it is on the screen). */
  onGain?: (from: DOMRect) => void
  /** How the game ended, marked on the kings (see endMarks). */
  ends?: EndMark[]
  /** The last move's verdict, said in full on its square ("Mistake"), then settling into its class badge. */
  verdict?: MoveClass
  /** Moves come faster than a slide: each piece glides on its own, so one can start before the last arrives. */
  quick?: boolean
  /** Arrived by stepping forward onto a Legendary move: the piece flies there (lib/legendaryFlight.ts). Left out where nobody steps through a game. */
  legendary?: boolean
  /** This move solved the puzzle: its piece rocks, or on mate the king falls and the squares it can't reach go red. */
  finish?: boolean
  /** Arrows and circles drawn by hand, kept by the page (Bootcamp shares them); without `onDraw` nobody can draw here. */
  drawn?: DrawShape[]
  onDraw?: (shapes: DrawShape[]) => void
}

/** Positions arriving closer together than this are someone tapping through the moves. */
const QUICK_STEP_MS = 350

/**
 * How the classification badge comes in: after the piece lands (one move at a time), straight
 * away when stepping through quickly (or it would never get to show), or straight away when the
 * verdict arrives for the position already on the board (nothing is sliding).
 */
type BadgeTiming = 'land' | 'quick' | 'late'

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** The square colour under a king, by how its game ended. */
const END_TINT: Record<EndKind, string> = { mate: 'end-loss', resign: 'end-loss', timeout: 'end-loss', winner: 'end-win', draw: 'end-draw' }

/** How long a game's end is spelled out (coloured square, label on its corner) before it settles to a badge. */
const END_INTRO_MS = 1800
/** How long a move's verdict is spelled out before it settles to its badge. */
const VERDICT_INTRO_MS = 1600

/** The piece that solved a puzzle rocks on its foot, a little bigger each time it leans, then settles. */
const ROCK: Keyframe[] = (
  [
    [0, 0, 1],
    [0.12, -11, 1.08],
    [0.21, 0, 1],
    [0.3, 11, 1.08],
    [0.39, 0, 1],
    [0.48, -10, 1.07],
    [0.57, 0, 1],
    [0.66, 8, 1.06],
    [0.82, -4, 1.03],
    [1, 0, 1],
  ] as const
).map(([offset, deg, scale], i) => ({ offset, rotate: `${deg}deg`, scale: `${scale}`, easing: i % 2 ? 'ease-in' : 'ease-out' }))
const ROCK_MS = 1500

/** A mated king tips over to one side (1: right, -1: left), with a small bounce, and stays down. */
const fall = (side: 1 | -1): Keyframe[] => [
  { offset: 0, rotate: '0deg', translate: '0 0', easing: 'ease-out' },
  { offset: 0.2, rotate: `${-6 * side}deg`, translate: '0 0', easing: 'cubic-bezier(0.55, 0, 0.9, 0.5)' },
  { offset: 0.62, rotate: `${90 * side}deg`, translate: `${-9 * side}% 5%`, easing: 'ease-out' },
  { offset: 0.8, rotate: `${82 * side}deg`, translate: `${-8 * side}% 4%`, easing: 'ease-in' },
  { offset: 1, rotate: `${90 * side}deg`, translate: `${-9 * side}% 5%` },
]
const FALL_MS = 620

/** The square a solving piece left: green rises in it (as in the XP bar), the points show, then leave, and it drains. */
const GAIN_MS = 1230
/** When the points leave it. */
const GAIN_LEAVES_MS = 970
const GAIN_FILL: Keyframe[] = [
  { offset: 0, clipPath: 'inset(100% 0 0 0)', easing: 'cubic-bezier(0.3, 0.7, 0.3, 1)' },
  { offset: 280 / GAIN_MS, clipPath: 'inset(0 0 0 0)' },
  { offset: GAIN_LEAVES_MS / GAIN_MS, clipPath: 'inset(0 0 0 0)', easing: 'ease-in' },
  { offset: 1, clipPath: 'inset(100% 0 0 0)' },
]
const GAIN_POINTS: Keyframe[] = [
  { offset: 0, scale: '0.5', opacity: 0 },
  { offset: 280 / GAIN_LEAVES_MS, scale: '0.5', opacity: 0, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' },
  { offset: 520 / GAIN_LEAVES_MS, scale: '1', opacity: 1 },
  { offset: 1, scale: '1', opacity: 1 },
]

/** Its label comes with the points and stays until they land. */
const GAIN_LABEL_MS = 1400
const GAIN_LABEL: Keyframe[] = [
  { offset: 0, opacity: 0, scale: '0.8' },
  { offset: 280 / GAIN_LABEL_MS, opacity: 0, scale: '0.8', easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' },
  { offset: 520 / GAIN_LABEL_MS, opacity: 1, scale: '1' },
  { offset: 1250 / GAIN_LABEL_MS, opacity: 1, scale: '1' },
  { offset: 1, opacity: 0, scale: '1' },
]

/** A square's column and row as you see it. */
const spotOf = (square: Square, orientation: Color): Spot => {
  const { left, top } = squarePosition(square, orientation)
  return [left / 12.5, top / 12.5]
}

/** How long until the piece that just moved lands: a dragged one is there already, a clicked one may still be sliding. */
function untilLanded(cg: Api, slideMs: number) {
  const slide = cg.state.animation.current
  return slide?.plan.anims.size ? Math.max(0, slide.start + slideMs - performance.now()) : 0
}

/** Where Chessground has put a piece, in px from the board's corner. Firefox drops a zero y: "translate(525px)". */
function pieceOffset(piece: HTMLElement): [x: string, y: string] | null {
  const m = piece.style.transform.match(/translate\(([-\d.e]+)px(?:,\s*([-\d.e]+)px)?\)/)
  return m && [m[1], m[2] ?? '0']
}

const PROMOTION_PIECES = ['q', 'n', 'r', 'b'] as const
const ROLE: Record<string, string> = { q: 'queen', n: 'knight', r: 'rook', b: 'bishop' }

const lastRank = (square: string) => square[1] === '8' || square[1] === '1'

/** How many half-moves into the game a position is, from its FEN's move number and side to move. */
function plyOf(fen: string) {
  const [, turn, , , , move] = fen.split(' ')
  return (Number(move) - 1) * 2 + (turn === 'b' ? 1 : 0)
}

/** Percent offsets of a square's top-left corner for the given orientation. */
function squarePosition(square: Square, orientation: Color) {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1]) - 1
  return orientation === 'white' ? { left: file * 12.5, top: (7 - rank) * 12.5 } : { left: (7 - file) * 12.5, top: rank * 12.5 }
}

/** Where the label goes: under the square the piece left, or over it when the piece went down the board; always on the board. */
function gainSide([from, to]: [Square, Square], orientation: Color) {
  const at = squarePosition(from, orientation)
  const over = at.top === 87.5 || (at.top > 0 && squarePosition(to, orientation).top > at.top)
  return `${over ? 'over' : 'under'} ${at.left === 0 ? 'edge-left' : at.left === 87.5 ? 'edge-right' : ''}`
}

export function Board({ fen, orientation, lastMove, shapes, theme, coordinates, onMove, annotation, viewOnly = false, locked = false, premove, autoQueen = false, wrong = false, gain, gainWords, onGain, ends, verdict, quick = false, legendary, finish = false, drawn, onDraw }: Props) {
  const el = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const api = useRef<Api | null>(null)
  const onMoveRef = useRef(onMove)
  const onGainRef = useRef(onGain)
  const gainSquare = useRef<HTMLDivElement>(null)
  const gainLabel = useRef<HTMLSpanElement>(null)
  // The promotion picker; for a premove it asks as the move is queued, and the piece waits with it (premovePiece).
  const [promotion, setPromotion] = useState<{ from: Square; to: Square; color: Color; premove?: boolean } | null>(null)
  const premovePiece = useRef<string | null>(null)
  // Alt held, read as a piece lands: it brings the picker back when promotions go straight to a queen.
  const altHeld = useRef(false)
  useEffect(() => {
    const track = (e: KeyboardEvent | PointerEvent) => (altHeld.current = e.altKey)
    const release = () => (altHeld.current = false)
    const events = ['keydown', 'keyup', 'pointerdown', 'pointerup'] as const
    for (const e of events) window.addEventListener(e, track, true)
    window.addEventListener('blur', release)
    return () => {
      for (const e of events) window.removeEventListener(e, track, true)
      window.removeEventListener('blur', release)
    }
  }, [])
  const { highlightLastMove, lastMoveColor, lastMoveCustom, lastMoveStrength, showLegalMoves, animation, moveEffects, soundVolume, palette } = useBoardPrefs()
  // How long a piece takes to slide to its square. The classification badge waits for it to land.
  const slideMs = quick || reducedMotion() ? 0 : ANIMATION_MS[animation]

  // Before the board update below, which can play a queued premove: it has to reach this render's onMove.
  useLayoutEffect(() => {
    onMoveRef.current = onMove
    onGainRef.current = onGain
  })
  // The position on the board before this one: a queued premove is played only when the game moves one ply on
  // into your turn (the computer's reply), and dropped when it goes anywhere else (a takeback).
  const shownFen = useRef(fen)

  // Pages build a fresh lastMove array on every render: key it by its squares, so a re-render
  // with the same move (e.g. an engine update) doesn't reconfigure the board mid-slide.
  const lastMoveKey = lastMove ? lastMove.join('') : ''
  const move = useMemo(() => (lastMoveKey ? ([lastMoveKey.slice(0, 2), lastMoveKey.slice(2, 4)] as [Square, Square]) : undefined), [lastMoveKey])
  // Likewise the arrows, which pages rebuild on every engine update, and the end-of-game marks.
  const shapesKey = JSON.stringify(shapes)
  const endsKey = JSON.stringify(ends ?? [])
  const endList = useMemo(() => JSON.parse(endsKey) as EndMark[], [endsKey])
  // A game's end is spelled out each time its final position comes up, then settles to the badges.
  const endsAt = `${fen}|${endsKey}`
  const [endIntro, setEndIntro] = useState({ at: endsAt, done: false })
  if (endIntro.at !== endsAt) setEndIntro({ at: endsAt, done: false })
  const introducing = endList.length > 0 && !endIntro.done
  // The first position, for building the board: it starts there rather than sliding in from the opening position.
  const initial = useRef({ fen, orientation, coordinates })

  const position = useMemo(() => {
    // Pages pass legal positions; skipping the check also allows a bare board (no kings) while loading.
    const chess = new Chess(fen, { skipValidation: true })
    const dests = new Map<Key, Key[]>()
    for (const sq of SQUARES) {
      const moves = chess.moves({ square: sq, verbose: true })
      if (moves.length) dests.set(sq, moves.map((m) => m.to))
    }
    return { chess, dests, turn: (chess.turn() === 'w' ? 'white' : 'black') as Color, check: chess.inCheck() }
  }, [fen])
  const mate = useMemo(() => (finish ? mateSquares(position.chess) : null), [finish, position])

  // The browser snaps a box to whole screen pixels when it paints it, but Chessground's squares only when
  // their offset is whole pixels too. On a board whose corner falls part-way through a pixel the two round
  // apart, and a hairline of the square underneath shows along a highlighted square's edge. So the board
  // sits a fraction of a pixel over, on the screen's pixel grid; its squares are whole pixels already
  // (src/lib/pixelGrid.ts).
  useLayoutEffect(() => {
    const box = root.current
    if (!box) return
    // The board's column moves with it, so the eval bar and the player bars stay in line.
    const column = box.closest<HTMLElement>('.board-column, .play-board') ?? box
    if (getComputedStyle(column).position === 'static') column.style.position = 'relative'
    const snap = () => {
      column.style.left = column.style.top = ''
      // Mid-resize it follows freely, and settles onto the grid when the resize stops (BOARD_SETTLE).
      if (boardResizing()) return
      const r = box.getBoundingClientRect()
      const unit = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pixel-unit')) || 1
      const off = (v: number) => Math.round(v / unit) * unit - v
      column.style.left = `${off(r.left + scrollX)}px`
      column.style.top = `${off(r.top + scrollY)}px`
    }
    snap()
    // It moves when the layout around it does: the window, the sidebar, the panel beside it.
    const watch = new ResizeObserver(snap)
    for (let node: Element | null = box; node && node !== document.body; node = node.parentElement) watch.observe(node)
    window.addEventListener(BOARD_SETTLE, snap)
    return () => {
      watch.disconnect()
      window.removeEventListener(BOARD_SETTLE, snap)
    }
  }, [])

  // Mount once, before the first paint; afterwards everything goes through api.set().
  useLayoutEffect(() => {
    if (!el.current) return
    api.current = Chessground(el.current, {
      fen: initial.current.fen,
      orientation: initial.current.orientation,
      coordinates: initial.current.coordinates,
      // Animation, highlights and move dots follow the settings: the update below sets them, before the first paint.
      movable: { free: false },
      premovable: { enabled: false },
      draggable: { showGhost: true },
      ranksPosition: 'left',
    })
    // Chessground watches its own size and repositions the pieces in place, but not where it is.
    const unwatch = freshBounds(el.current, api.current)
    return () => {
      unwatch()
      api.current?.destroy()
      api.current = null
    }
  }, [])

  // A king's end-of-game badge takes the corner over the move's badge, should they share a square.
  const endOnLanding = Boolean(lastMove && endList.some((m) => m.square === lastMove[1]))
  const badge = (annotation || wrong) && lastMove && !endOnLanding ? squarePosition(lastMove[1], orientation) : null
  const badgeKey = badge ? `${lastMove!.join('')}-${annotation ?? 'wrong'}` : ''
  const celebrate = Boolean(legendary) && moveEffects && annotation === 'brilliant'
  // Each badge's timing is worked out when it first appears, from when the position before came in.
  // The badge itself waits for that (a re-render before the frame is painted), so it never starts with the wrong one.
  const shownAt = useRef({ fen, at: -Infinity })
  const [badgeShown, setBadgeShown] = useState<{ key: string; timing: BadgeTiming } | null>(null)
  // The position a Legendary move is arriving at; `there` when you put the piece on its square yourself.
  const [arrival, setArrival] = useState<{ fen: string; there: boolean } | null>(null)
  const flying = arrival?.fen === fen && slideMs > 0
  // When the piece is down: everything that waits for it goes by this.
  const landMs = !flying ? slideMs : arrival.there ? 0 : FLIGHT.land
  const darkSheet = useRef<HTMLCanvasElement>(null)
  const glowSheet = useRef<HTMLCanvasElement>(null)
  const takenLayer = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const now = performance.now()
    const last = shownAt.current
    const moved = last.fen !== fen
    if (moved) shownAt.current = { fen, at: now }
    const timing: BadgeTiming = !moved ? 'late' : now - last.at < QUICK_STEP_MS ? 'quick' : 'land'
    // Only a move played out at normal speed flies: not a quick tap through, not a late verdict.
    if (moved) {
      const flies = Boolean(badgeKey && celebrate && timing === 'land')
      if (flies) hushMove()
      setArrival(flies ? { fen, there: !api.current?.state.pieces.has(badgeKey.slice(0, 2) as Key) } : null)
    }
    if (!badgeKey) return
    setBadgeShown((b) => (b?.key === badgeKey ? b : { key: badgeKey, timing }))
  }, [fen, badgeKey, celebrate])

  // Drawn by hand and kept by the page: every update below would clear them, so it carries them.
  const drawnKey = drawn && JSON.stringify(drawn)
  const drawnNow = useRef(drawnKey)
  useLayoutEffect(() => {
    drawnNow.current = drawnKey
  })

  // Before paint (as is the mount above), so a new board's first frame already shows its position.
  useLayoutEffect(() => {
    api.current?.set({
      ...(drawnNow.current !== undefined && { drawable: { shapes: JSON.parse(drawnNow.current) as DrawShape[] } }),
      fen,
      viewOnly,
      orientation,
      turnColor: position.turn,
      check: position.check,
      lastMove: move,
      coordinates,
      animation: { enabled: slideMs > 0, duration: slideMs },
      highlight: {
        lastMove: highlightLastMove,
        check: true,
        custom: new Map<Key, string>([
          // All but the mating piece's own square, which keeps the last move's colour.
          ...(mate ? mate.squares.filter((sq) => sq !== move?.[1]).map((sq) => [sq as Key, 'mated'] as const) : []),
          ...(introducing ? endList.map((m) => [m.square as Key, END_TINT[m.kind]] as const) : []),
        ]),
      },
      movable: {
        showDests: showLegalMoves,
        // With premoves on, your pieces can be picked up on the computer's turn too.
        color: locked ? undefined : premove ?? position.turn,
        dests: locked ? new Map() : position.dests,
        events: {
          after: (orig, dest, meta) => {
            const piece = position.chess.get(orig as Square)
            if (piece?.type !== 'p' || !lastRank(dest)) return onMoveRef.current({ from: orig, to: dest })
            // A premove's piece was picked as it was queued (if the picker was still open, it asks now).
            const pick = meta.premove ? premovePiece.current : autoQueen && !altHeld.current ? 'q' : null
            premovePiece.current = null
            if (pick) onMoveRef.current({ from: orig, to: dest, promotion: pick })
            else setPromotion({ from: orig as Square, to: dest as Square, color: position.turn })
          },
        },
      },
      premovable: {
        enabled: Boolean(premove) && !locked,
        showDests: showLegalMoves,
        events: {
          set: (orig, dest) => {
            playSound('premove', soundVolume)
            premovePiece.current = null
            const pawn = api.current?.state.pieces.get(orig)
            if (pawn?.role !== 'pawn' || !lastRank(dest)) return
            if (autoQueen && !altHeld.current) premovePiece.current = 'q'
            else setPromotion({ from: orig as Square, to: dest as Square, color: pawn.color, premove: true })
          },
        },
      },
    })
    setPromotion(null)
    const before = shownFen.current
    shownFen.current = fen
    if (locked) api.current?.cancelPremove()
    else if (before !== fen && position.turn === premove) {
      if (plyOf(fen) === plyOf(before) + 1) api.current?.playPremove()
      else api.current?.cancelPremove()
    }
  }, [fen, viewOnly, locked, premove, orientation, position, move, coordinates, highlightLastMove, showLegalMoves, soundVolume, autoQueen, slideMs, endList, introducing, mate])

  // Chessground draws the file and rank labels only when it builds the board: rebuild it when they're
  // switched on or off (the update above has just told it which).
  const drawnCoordinates = useRef(coordinates)
  useLayoutEffect(() => {
    if (drawnCoordinates.current === coordinates) return
    drawnCoordinates.current = coordinates
    api.current?.redrawAll()
  }, [coordinates])

  const onDrawRef = useRef(onDraw)
  useEffect(() => {
    onDrawRef.current = onDraw
  })
  const canDraw = Boolean(onDraw)
  useEffect(() => {
    if (drawnKey === undefined) return
    api.current?.set({ drawable: { enabled: canDraw, onChange: (shapes) => onDrawRef.current?.(shapes) } })
    api.current?.setShapes(JSON.parse(drawnKey))
  }, [drawnKey, canDraw])

  // Chessground keeps what's drawn by hand, the arrow on its way with the mouse too; its own drawing of it is hidden
  // (index.css), and redone whenever that changes.
  const [hand, setHand] = useState('[]')
  const drawable = drawnKey !== undefined
  useEffect(() => {
    if (!drawable || !el.current) return
    const read = () => {
      const { shapes: done = [], current } = api.current?.state.drawable ?? {}
      const now = current?.mouseSq ? current : null
      const is = (a: DrawShape, b: DrawShape) => a.orig === b.orig && a.dest === b.dest && a.brush === b.brush
      const again = Boolean(now && done.some((s) => is(s, now)))
      const list: Arrow[] = [...done, ...(now && !again ? [now] : [])].map((s) => ({ from: s.orig, to: s.dest, kind: `var(--draw-${s.brush})`, going: again && is(s, now!) }))
      setHand(JSON.stringify(list))
    }
    read()
    const watch = new MutationObserver(read)
    watch.observe(el.current, { childList: true, subtree: true })
    return () => watch.disconnect()
  }, [drawable])

  const colors = boardColors(theme, palette)
  const pale = paleBoard(colors.light)
  const arrows = useMemo(() => {
    const auto = (JSON.parse(shapesKey) as DrawShape[]).map(({ orig, dest, brush = 'best' }): Arrow => {
      if (!dest) return { from: orig, kind: RINGS[brush] ?? 'threat' }
      const says = SAYS[brush] ?? (brush as ArrowKind)
      return { from: orig, to: dest, kind: says === 'threat' && mates(fen, orig as Square, dest as Square) ? 'mate' : says }
    })
    // The best move comes first, and lies on top.
    return arrowsSvg([...auto.reverse(), ...(JSON.parse(hand) as Arrow[])], position.chess.board().flat().flatMap((p) => (p ? [p.square] : [])), orientation, pale)
  }, [shapesKey, hand, fen, position, orientation, pale])
  const style = {
    '--board-image': boardImage(colors.light, colors.dark),
    '--sq-light': colors.light,
    '--sq-dark': colors.dark,
    '--last-move': lastMoveTint(lastMoveColor, colors, lastMoveCustom, lastMoveStrength),
    '--slide-ms': `${landMs}ms`,
    '--end-intro': `${END_INTRO_MS}ms`,
  } as CSSProperties

  // Called off (the ✕, or a click away): a queued premove is dropped, a move just made goes back.
  const cancelPromotion = () => {
    if (promotion?.premove) api.current?.cancelPremove()
    else api.current?.set({ fen })
    setPromotion(null)
  }

  // The picker drops down from the promotion square, toward the centre of the board.
  const pickerFile = promotion ? promotion.to.charCodeAt(0) - 97 : 0
  const column = orientation === 'white' ? pickerFile : 7 - pickerFile
  const fromTop = promotion ? (promotion.to[1] === '8') === (orientation === 'white') : true


  useEffect(() => {
    if (!endList.length) return
    const t = setTimeout(() => setEndIntro((e) => (e.at === endsAt ? { ...e, done: true } : e)), landMs + END_INTRO_MS)
    return () => clearTimeout(t)
  }, [endsAt, endList.length, landMs])

  // A board you can step through a game on: the sound is there even if the first step is a Legendary move.
  const steps = legendary !== undefined
  useEffect(() => {
    if (steps && moveEffects && soundVolume > 0) void readyLegendary()
  }, [steps, moveEffects, soundVolume])

  // A Legendary move's flight. The update above has just started Chessground's slide: it's called off, which puts every
  // piece in its place, and the piece flies there instead. Before paint, so the slide is never seen.
  useLayoutEffect(() => {
    const cg = api.current
    if (!arrival || !move || !cg) return
    if (!flying) return playLegendary(soundVolume, performance.now())
    const plan = cg.state.animation.current?.plan
    cg.state.animation.current = undefined
    cg.state.dom.redrawNow()
    const onSquare = (key: Key) => [...(el.current?.querySelectorAll<HTMLElement>('cg-board piece:not(.ghost)') ?? [])].find((p) => (p as HTMLElement & { cgKey?: Key }).cgKey === key)
    const from = spotOf(move[0], orientation)
    const to = spotOf(move[1], orientation)
    const motions: (Animation | undefined)[] = []
    const piece = arrival.there ? undefined : onSquare(move[1])
    const at = piece && pieceOffset(piece)
    let flight: Animation | null = null
    if (piece && at) {
      piece.classList.add('flying')
      // Chessground places a piece with its transform: its middle is there, not where its box is.
      flight = piece.animate(flightOf(from, to, { origin: `calc(${at[0]}px + 50%) calc(${at[1]}px + 50%)` }), FLIGHT.rest)
      flight.onfinish = () => piece.classList.remove('flying')
      motions.push(flight)
      // Castling: the rook goes with the king.
      for (const [key, [files, ranks]] of plan?.anims ?? []) {
        const side = orientation === 'white' ? 100 : -100
        if (key !== move[1]) motions.push(onSquare(key)?.animate({ translate: [`${files * side}% ${-ranks * side}%`, '0 0'] }, { duration: FLIGHT.there, easing: 'ease-in-out' }))
      }
      // What it takes stays until it's hit (a pawn that has just promoted is no longer there).
      for (const [key, { color, role }] of plan?.fadings ?? []) {
        if (key === move[0] || !takenLayer.current) continue
        const taken = document.createElement('div')
        const { left, top } = squarePosition(key as Square, orientation)
        taken.className = `card-piece ${color} ${role}`
        taken.style.left = `${left}%`
        taken.style.top = `${top}%`
        takenLayer.current.append(taken)
        const gone = taken.animate(TAKEN, { duration: TAKEN_MS, delay: FLIGHT.land - CONTACT_MS, easing: 'ease-out', fill: 'both' })
        gone.onfinish = () => taken.remove()
        motions.push(gone)
      }
    }
    let going = true
    let quiet = () => {}
    const sound = (landsAt: number) => going && (quiet = playLegendary(soundVolume, landsAt))
    // Its start is known once its first frame is on its way; you see each frame about one later (16 ms).
    if (flight) flight.ready.then((f) => sound(Number(f.startTime) + FLIGHT.land + 16), () => {})
    else sound(performance.now())
    const dark = flight ? darkSheet.current?.getContext('2d') : undefined
    const glow = glowSheet.current?.getContext('2d')
    if (glow)
      void followFlight(flight, { dark: dark ?? undefined, glow, from, to }, () => going).then(() => {
        if (going) motions.push(root.current?.animate(BUMP, BUMP_MS))
      })
    const layer = takenLayer.current
    return () => {
      going = false
      quiet()
      for (const m of motions) m?.cancel()
      piece?.classList.remove('flying')
      layer?.replaceChildren()
    }
    // Only as it arrives: not again for a new volume, or the board turned round.
  }, [arrival])

  // A solved puzzle's last move, once its piece has landed: the piece rocks, or the mated king falls.
  useLayoutEffect(() => {
    const cg = api.current
    if (!finish || !move || !cg) return
    const square = mate?.king ?? move[1]
    // After a drag, Chessground moves the piece's element to its new square only on the next frame: do it now, to find it.
    cg.state.dom.redrawNow()
    const piece = [...(el.current?.querySelectorAll<HTMLElement>('cg-board piece:not(.ghost, .fading)') ?? [])].find((p) => (p as HTMLElement & { cgKey?: Key }).cgKey === square)
    if (!piece) return
    const still = slideMs === 0
    if (still && !mate) return
    // Chessground places a piece with its transform, so the point it turns on has to move with it (a slide, a resize).
    const foot = mate ? '58%' : '90%'
    const anchor = () => {
      const at = pieceOffset(piece)
      const origin = at ? `calc(${at[0]}px + 50%) calc(${at[1]}px + ${foot})` : ''
      if (piece.dataset.origin === origin) return
      piece.dataset.origin = origin
      piece.style.transformOrigin = origin
    }
    anchor()
    const watch = new MutationObserver(anchor)
    watch.observe(piece, { attributes: true, attributeFilter: ['style'] })
    const delay = untilLanded(cg, slideMs)
    const side = mate && squarePosition(mate.king, orientation).left < squarePosition(move[1], orientation).left ? -1 : 1
    const motion = mate ? piece.animate(fall(side), { duration: FALL_MS, delay, fill: 'both' }) : piece.animate(ROCK, { duration: ROCK_MS, delay })
    if (still) motion.finish()
    return () => {
      motion.cancel()
      watch.disconnect()
      piece.style.transformOrigin = ''
      delete piece.dataset.origin
    }
  }, [finish, fen, move, mate, orientation, slideMs])

  // The points a solve earned, on the square its piece left; then they're off (onGain).
  useLayoutEffect(() => {
    const square = gainSquare.current
    if (!gain || !move || !square || !api.current) return
    const delay = untilLanded(api.current, slideMs)
    const fill = square.animate(GAIN_FILL, { duration: GAIN_MS, delay, fill: 'both' })
    // Once they've left, the number is gone from the square (its own style hides it).
    const points = square.firstElementChild?.animate(GAIN_POINTS, { duration: GAIN_LEAVES_MS, delay })
    const label = gainLabel.current?.animate(GAIN_LABEL, { duration: GAIN_LABEL_MS, delay })
    const leave = setTimeout(() => onGainRef.current?.(square.getBoundingClientRect()), delay + GAIN_LEAVES_MS)
    return () => {
      clearTimeout(leave)
      fill.cancel()
      points?.cancel()
      label?.cancel()
    }
  }, [gain, move, slideMs])

  return (
    <div ref={root} className={`board ${flying ? 'legendary' : ''} ${quick ? 'quick' : ''}`} style={style}>
      <div ref={el} className="board-cg" />
      {arrows && <svg className="board-arrows" viewBox="0 0 8 8" aria-hidden dangerouslySetInnerHTML={{ __html: arrows }} />}
      {flying && (
        // Keyed by the position, so one Legendary move after another starts on clean sheets.
        <Fragment key={fen}>
          <canvas ref={glowSheet} className="board-light low" width={8} height={8} aria-hidden />
          <div ref={takenLayer} className="board-taken" aria-hidden />
          <canvas ref={darkSheet} className="board-light" width={8} height={8} aria-hidden />
        </Fragment>
      )}
      {gain && lastMove && (
        <div ref={gainSquare} className="board-gain" style={{ left: `${squarePosition(lastMove[0], orientation).left}%`, top: `${squarePosition(lastMove[0], orientation).top}%` }} aria-hidden>
          <b>{gain}</b>
        </div>
      )}
      {gain && gainWords && lastMove && (
        <span ref={gainLabel} className={`board-gain-label ${gainSide(lastMove, orientation)}`} style={{ '--x': `${squarePosition(lastMove[0], orientation).left}%`, '--y': `${squarePosition(lastMove[0], orientation).top}%` } as CSSProperties} aria-hidden>
          {gainWords}
        </span>
      )}
      {endList.map((m) => {
        const at = squarePosition(m.square, orientation)
        return (
          <div key={m.square} className={`board-end ${at.left === 87.5 ? 'edge-right' : ''}`} style={{ left: `${at.left}%`, top: `${at.top}%` }}>
            {/* Keyed by the showing, so each one starts again from the label. */}
            <EndChip key={endsAt} mark={m} topRow={at.top === 0} rightEdge={at.left === 87.5} settleAfter={landMs + END_INTRO_MS} />
          </div>
        )
      })}
      {verdict &&
        lastMove &&
        (() => {
          const at = squarePosition(lastMove[1], orientation)
          return (
            <div className={`board-end ${at.left === 87.5 ? 'edge-right' : ''}`} style={{ left: `${at.left}%`, top: `${at.top}%` }}>
              {/* Keyed by the move and verdict, so each showing starts again from the word. */}
              <MorphChip
                key={`${fen}|${verdict}`}
                label={CLASS_INFO[verdict].label}
                tone={CLASS_INFO[verdict].color}
                glyph={
                  <>
                    <rect x="3" y="3" width="94" height="94" rx="17" fill="none" stroke="#fff" strokeWidth="6" />
                    <ClassMark cls={verdict} />
                  </>
                }
                // On a white label, whatever the page's theme.
                verdict={{ words: `var(--verdict-${verdict}-on-white)` }}
                topRow={at.top === 0}
                rightEdge={at.left === 87.5}
                settleAfter={slideMs + VERDICT_INTRO_MS}
              />
            </div>
          )
        })()}
      {badge && badgeShown?.key === badgeKey && (
        // Keyed by the move, so the badge pops in afresh on every move rather than jumping squares.
        <div key={badgeKey} className={`board-badge ${badgeShown.timing} ${wrong ? 'wrong' : ''} ${flying ? 'legendary' : ''} ${badge.left === 87.5 ? 'edge-right' : ''} ${badge.top === 0 ? 'top-row' : ''}`} style={{ left: `${badge.left}%`, top: `${badge.top}%` }} aria-hidden>
          {flying && <span className={`board-word ${badge.left < 50 ? '' : 'left'}`} style={{ background: CLASS_INFO.brilliant.color }}>{CLASS_INFO.brilliant.label}!</span>}
          {wrong ? <WrongMark size={28} /> : <ClassIcon cls={annotation!} size={28} />}
        </div>
      )}
      {promotion && (
        <div
          className="promotion"
          onClick={cancelPromotion}
        >
          <div
            className={`promotion-choices ${fromTop ? 'top' : 'bottom'}`}
            style={{ left: `${column * 12.5}%` }}
            onClick={(e) => e.stopPropagation()}
          >
            {PROMOTION_PIECES.map((p) => (
              <button
                key={p}
                className="promotion-piece"
                aria-label={`Promote to ${ROLE[p]}`}
                onClick={() => {
                  if (promotion.premove) premovePiece.current = p
                  else onMoveRef.current({ from: promotion.from, to: promotion.to, promotion: p })
                  setPromotion(null)
                }}
              >
                <PieceIcon role={ROLE[p]} color={promotion.color} />
              </button>
            ))}
            {/* At the far end from the promotion square, as on Chess.com. */}
            <button className="promotion-cancel" aria-label="Cancel promotion" title="Cancel" onClick={cancelPromotion}>
              <svg viewBox="0 0 24 24" aria-hidden>
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
