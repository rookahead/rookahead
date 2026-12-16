// Our arrows on the Get started page's boards: slim and see-through, so the pieces stay the thing you look at. White is
// the move to play, with Best's star in the middle; slate is what a piece is after: plain for a threat, the tipped king
// for mate. A knight's arrow bends like its move, or goes straight when a piece stands on the bend. Squares are the units.
import { KING } from '../../components/MedalIcon'
import MARKS from '../../verdictMarks.json'
import type { Places } from './games'

export type ArrowKind = 'best' | 'threat' | 'mate'
/** From and to ("f1c4"), and what it says, or a colour (Bootcamp's drawn ones). */
export type Arrow = [string, ArrowKind | `#${string}`]

const SLATE = '#565a86'
const INK = '#1b2350'
const STAR = `<path fill-rule="evenodd" transform="translate(12 12) scale(.36) translate(-50 -50)" d="${MARKS.best.d}"/>`
const TIPPED = `<g transform="scale(.24) translate(45.64 12.16) scale(3.485)"><path d="${KING}" transform="rotate(-58 6 20.9)"/></g>`

interface Look {
  color: string
  /** What sits in the middle, on a disc of the arrow's colour. */
  mark?: { svg: string; ink: string; size: number }
}

const LOOKS: Record<ArrowKind, Look> = {
  best: { color: '#fff', mark: { svg: STAR, ink: INK, size: 0.27 } },
  threat: { color: SLATE },
  mate: { color: SLATE, mark: { svg: TIPPED, ink: '#fff', size: 0.37 } },
}

type Point = [number, number]
const centre = (s: string): Point => [s.charCodeAt(0) - 96.5, 8.5 - Number(s[1])]
const square = (x: number, y: number) => String.fromCharCode(x + 96.5) + (8.5 - y)

/** How far from the middle of its square an arrow starts, its head's length and half-width, and its own half-width. */
const START = 0.36
const HEAD = 0.29
const WING = 0.2
const HALF = 0.072

/** The arrow's outline, and where its mark sits. */
function shape(from: string, to: string, taken: string[]): { d: string; middle: Point } {
  const a = centre(from)
  const b = centre(to)
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const wide = Math.abs(dx) > Math.abs(dy)
  const bend = wide
    ? [square(a[0] + dx / 2, a[1]), square(a[0] + dx, a[1])]
    : [square(a[0], a[1] + dy / 2), square(a[0], a[1] + dy)]
  const corner: Point | null = Math.abs(dx * dy) === 2 && !bend.some((s) => taken.includes(s)) ? (wide ? [b[0], a[1]] : [a[0], b[1]]) : null
  const legs: [Point, Point][] = corner ? [[a, corner], [corner, b]] : [[a, b]]
  const lengths = legs.map(([p, q]) => Math.hypot(q[0] - p[0], q[1] - p[1]))
  const dirs = legs.map(([p, q], i): Point => [(q[0] - p[0]) / lengths[i], (q[1] - p[1]) / lengths[i]])
  // It stops short of a piece, and runs to the middle of an empty square.
  const tip = lengths.reduce((x, y) => x + y, 0) - (taken.includes(to) ? 0.26 : 0.02)
  const neck = tip - HEAD

  const along = (d: number) => {
    const i = corner && d > lengths[0] ? 1 : 0
    const rest = i ? d - lengths[0] : d
    const p = legs[i][0]
    const u = dirs[i]
    return { p: [p[0] + u[0] * rest, p[1] + u[1] * rest] as Point, u }
  }
  const beside = (q: { p: Point; u: Point }, ahead: number, side: number): Point => [q.p[0] + q.u[0] * ahead - q.u[1] * side, q.p[1] + q.u[1] * ahead + q.u[0] * side]

  const left = [beside(along(START), 0, HALF)]
  const right = [beside(along(START), 0, -HALF)]
  if (corner && neck > lengths[0] + HALF) {
    const [u, v] = dirs
    for (const [k, edge] of [[1, left], [-1, right]] as const) edge.push([corner[0] - (u[1] + v[1]) * HALF * k, corner[1] + (u[0] + v[0]) * HALF * k])
  }
  left.push(beside(along(neck), 0, HALF))
  right.push(beside(along(neck), 0, -HALF))
  const points = [...left, beside(along(tip), -HEAD, WING), along(tip).p, beside(along(tip), -HEAD, -WING), ...right.reverse()]
  const span = tip - START
  const middle = along(corner ? 1.5 : START + (span - (span < 1.2 ? 0.12 : 0)) * 0.46).p
  return { d: `M${points.map((p) => p.map((v) => v.toFixed(3)).join(' ')).join('L')}Z`, middle }
}

/** The arrows over a board, as the inside of an 8×8 SVG. */
export function arrowsSvg(list: Arrow[], at: Places): string {
  const taken = Object.values(at)
  return list
    .map(([move, kind]) => {
      const look: Look = kind.startsWith('#') ? { color: kind } : LOOKS[kind as ArrowKind]
      const { d, middle: [x, y] } = shape(move.slice(0, 2), move.slice(2), taken)
      const line = `<path d="${d}" fill="${look.color}" stroke="${look.color}" stroke-width=".035" stroke-linejoin="round" opacity=".9"/>`
      if (!look.mark) return line
      const { svg, ink, size } = look.mark
      return `${line}<circle cx="${x}" cy="${y}" r=".2" fill="${look.color}"/><g fill="${ink}" transform="translate(${x} ${y}) scale(${size / 24}) translate(-12 -12)">${svg}</g>`
    })
    .join('')
}
