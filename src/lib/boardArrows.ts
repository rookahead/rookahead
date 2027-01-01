// The arrows on every board: slim and see-through, so the pieces stay the thing you look at. White is the move to play,
// with Best's star in the middle (the engine's other lines are thin and faint); slate is what a piece is after: plain
// for a threat, a pin for a pin, the tipped king for mate. A mistake you played is its verdict's colour and mark, and the ones drawn by
// hand are plain and softer. A knight's arrow bends like its move, or goes straight when a piece stands on the bend.
// Squares are the units.
import { KING } from '../components/MedalIcon'
import MARKS from '../verdictMarks.json'
import { CLASS_INFO, MARK_INK, type MoveClass } from './classify'
import type { Color } from './evaluation'

/** What an arrow says, or just its colour (the ones drawn by hand). */
export type ArrowKind = 'best' | 'alt' | 'threat' | 'pin' | 'mate' | `verdict-${MoveClass}` | `#${string}` | `var(${string})`

export interface Arrow {
  from: string
  /** Left out: the square itself is filled. */
  to?: string
  kind: ArrowKind
  /** About to be rubbed out: it's being drawn over again. */
  going?: boolean
}

interface Look {
  color: string
  /** Beside the best move, the engine's other lines: thinner and fainter. */
  thin?: boolean
  /** What sits in the middle, on a disc of the arrow's colour. */
  mark?: { svg: string; ink: string; size: number }
}

const SLATE = '#565a86'
const INK = '#1b2350'
/** Round a white arrow on a board with pale squares, where it would melt into them. */
const EDGE = 'rgba(27, 35, 80, .5)'
const sign = (d: string, scale: number) => `<path fill-rule="evenodd" transform="translate(12 12) scale(${scale}) translate(-50 -50)" d="${d}"/>`
const TIPPED = `<g transform="scale(.24) translate(45.64 12.16) scale(3.485)"><path d="${KING}" transform="rotate(-58 6 20.9)"/></g>`
const PIN = '<circle cx="15" cy="9" r="6"/><path d="M3 21L9.4 11.8L12.2 14.6Z"/>'
/** The verdicts too light for a white mark. */
const LIGHT: ReadonlySet<MoveClass> = new Set(['mistake', 'inaccuracy'])

function lookOf(kind: ArrowKind): Look {
  if (kind === 'best') return { color: '#fff', mark: { svg: sign(MARKS.best.d, 0.36), ink: INK, size: 0.27 } }
  if (kind === 'alt') return { color: '#fff', thin: true }
  if (kind === 'threat') return { color: SLATE }
  if (kind === 'pin') return { color: SLATE, mark: { svg: PIN, ink: '#fff', size: 0.25 } }
  if (kind === 'mate') return { color: SLATE, mark: { svg: TIPPED, ink: '#fff', size: 0.37 } }
  if (!kind.startsWith('verdict-')) return { color: kind }
  const cls = kind.slice(8) as MoveClass
  return { color: CLASS_INFO[cls].color, mark: { svg: sign(MARKS[cls].d, 0.34), ink: LIGHT.has(cls) ? MARK_INK : '#fff', size: 0.3 } }
}

type Point = [number, number]
/** The middle of a square, as the board is turned. */
function centre(s: string, side: Color): Point {
  const x = s.charCodeAt(0) - 96.5
  const y = 8.5 - Number(s[1])
  return side === 'white' ? [x, y] : [8 - x, 8 - y]
}
const same = (p: Point, x: number, y: number) => p[0] === x && p[1] === y

/** How far from the middle of its square an arrow starts, its head's length and half-width, and its own half-width. */
const START = 0.36
const HEAD = 0.29
const WING = 0.2
const HALF = 0.072
/** The mark's disc. An arrow of a square or so has a smaller one at its tail, so its head still shows, and the shortest none. */
const DISC = 0.2
const SHORT = 0.95
const SHORTEST = 0.5
/** The thin ones' half-width, and how far an arrow holds back from a square another one comes into beside it. */
const THIN = 0.05
const ROOM = 0.16

/** The arrow's outline, and where its mark sits and how big it is. `taken`: the squares with a piece on. */
function shape(a: Point, b: Point, taken: Point[], thin: boolean, crowded: boolean): { d: string; middle: Point; size: number } {
  const on = (x: number, y: number) => taken.some((p) => same(p, x, y))
  const half = thin ? THIN : HALF
  const wing = thin ? WING * 0.8 : WING
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const wide = Math.abs(dx) > Math.abs(dy)
  const blocked = wide ? on(a[0] + dx / 2, a[1]) || on(b[0], a[1]) : on(a[0], a[1] + dy / 2) || on(a[0], b[1])
  const corner: Point | null = Math.abs(dx * dy) === 2 && !blocked ? (wide ? [b[0], a[1]] : [a[0], b[1]]) : null
  const legs: [Point, Point][] = corner ? [[a, corner], [corner, b]] : [[a, b]]
  const lengths = legs.map(([p, q]) => Math.hypot(q[0] - p[0], q[1] - p[1]))
  const dirs = legs.map(([p, q], i): Point => [(q[0] - p[0]) / lengths[i], (q[1] - p[1]) / lengths[i]])
  // It stops short of a piece, and runs to the middle of an empty square.
  const whole = lengths.reduce((x, y) => x + y, 0) - (on(b[0], b[1]) ? 0.26 : 0.02)
  const tip = crowded ? Math.max(whole - ROOM, START + HEAD + 0.06) : whole
  const neck = tip - HEAD

  const along = (d: number) => {
    const i = corner && d > lengths[0] ? 1 : 0
    const rest = i ? d - lengths[0] : d
    const p = legs[i][0]
    const u = dirs[i]
    return { p: [p[0] + u[0] * rest, p[1] + u[1] * rest] as Point, u }
  }
  const beside = (q: { p: Point; u: Point }, ahead: number, side: number): Point => [q.p[0] + q.u[0] * ahead - q.u[1] * side, q.p[1] + q.u[1] * ahead + q.u[0] * side]

  const left = [beside(along(START), 0, half)]
  const right = [beside(along(START), 0, -half)]
  if (corner && neck > lengths[0] + half) {
    const [u, v] = dirs
    for (const [k, edge] of [[1, left], [-1, right]] as const) edge.push([corner[0] - (u[1] + v[1]) * half * k, corner[1] + (u[0] + v[0]) * half * k])
  }
  left.push(beside(along(neck), 0, half))
  right.push(beside(along(neck), 0, -half))
  const points = [...left, beside(along(tip), -HEAD, wing), along(tip).p, beside(along(tip), -HEAD, -wing), ...right.reverse()]
  const span = tip - START
  const short = span < SHORT
  const mid = short ? START + 0.06 : corner ? 1.5 : START + (span - (span < 1.2 ? 0.12 : 0)) * 0.46
  // A pin's arrow runs over the pinned piece: its mark moves off it, to the clear spot nearest the middle.
  const room = (d: number) => Math.min(...taken.map((p) => Math.hypot(p[0] - along(d).p[0], p[1] - along(d).p[1])))
  const spots = Array.from({ length: 41 }, (_, i) => START + 0.1 + ((neck - START - 0.1) * i) / 40)
  const clear = taken.length && !short && room(mid) < 0.49 ? spots.filter((d) => room(d) >= 0.49).sort((p, q) => Math.abs(p - mid) - Math.abs(q - mid))[0] : undefined
  const middle = along(clear ?? mid).p
  return { d: `M${points.map((p) => p.map((v) => v.toFixed(3)).join(' ')).join('L')}Z`, middle, size: span < SHORTEST ? 0 : short ? 0.72 : 1 }
}

/** Another arrow comes into the same square from close beside this one. */
function crowded(list: Arrow[], arrow: Arrow, side: Color): boolean {
  if (!arrow.to) return false
  const b = centre(arrow.to, side)
  const turn = (s: string) => {
    const a = centre(s, side)
    return Math.atan2(b[1] - a[1], b[0] - a[0])
  }
  return list.some((other) => {
    if (other.to !== arrow.to || other.from === arrow.from) return false
    const gap = Math.abs(turn(other.from) - turn(arrow.from))
    return Math.min(gap, 2 * Math.PI - gap) < 1.2
  })
}

/** The arrows over a board, as the inside of an 8×8 SVG. `taken`: the squares with a piece on; `pale`: its light squares are nearly white. */
export function arrowsSvg(list: Arrow[], taken: string[], side: Color = 'white', pale = false): string {
  const pieces = taken.map((s) => centre(s, side))
  return list
    .map((arrow) => {
      const { color, thin = false, mark } = lookOf(arrow.kind)
      const a = centre(arrow.from, side)
      const opacity = arrow.going ? 0.4 : thin ? 0.62 : arrow.kind.startsWith('var(') ? 0.82 : 0.9
      if (!arrow.to) return ''
      const { d, middle: [x, y], size } = shape(a, centre(arrow.to, side), pieces, thin, crowded(list, arrow, side))
      const edge = pale && color === '#fff' ? `<g fill="none" stroke="${EDGE}" stroke-linejoin="round"><path d="${d}" stroke-width=".1"/>${mark && size ? `<circle cx="${x}" cy="${y}" r="${DISC * size}" stroke-width=".07"/>` : ''}</g>` : ''
      const line = `<g opacity="${opacity}">${edge}<path d="${d}" style="fill:${color};stroke:${color}" stroke-width=".035" stroke-linejoin="round"/></g>`
      if (!mark || !size) return line
      return `${line}<circle cx="${x}" cy="${y}" r="${DISC * size}" fill="${color}"/><g fill="${mark.ink}" transform="translate(${x} ${y}) scale(${(mark.size * size) / 24}) translate(-12 -12)">${mark.svg}</g>`
    })
    .join('')
}

/** The marked squares, filled, as the inside of an 8×8 SVG: it goes under the pieces. */
export function squaresSvg(list: Arrow[], side: Color = 'white'): string {
  return list
    .filter((arrow) => !arrow.to)
    .map(({ from, kind, going }) => {
      const [x, y] = centre(from, side)
      return `<rect x="${x - 0.5}" y="${y - 0.5}" width="1" height="1" style="fill:${lookOf(kind).color}" opacity="${going ? 0.3 : 0.7}"/>`
    })
    .join('')
}
