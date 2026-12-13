// The shape of a rating's line: which points it goes through, a smooth curve through them, and the ratings and dates
// it's ruled with.
import type { RatingPoint } from './profile'

/** Days played before the line goes day by day instead of game by game. */
const BY_DAY = 12
/** Points a line has at most: more and they're closer together than the line is thick. */
const MOST = 180

/**
 * The points a line is drawn through: where each day ended once there are enough days, else every game. They're spaced
 * evenly, not by the clock: an evening of twenty games would be a spike, and the week after it one long straight line.
 */
export function linePoints(points: RatingPoint[]): RatingPoint[] {
  const days = new Map(points.map((p) => [new Date(p.at).toDateString(), p]))
  const list = days.size >= BY_DAY ? [...days.values()] : points
  if (list.length <= MOST) return list
  return Array.from({ length: MOST }, (_, i) => list[Math.round((i / (MOST - 1)) * (list.length - 1))])
}

/** Round ratings to rule the graph at, highest first: five at most, the line always between the outer two. */
export function ruled(lo: number, hi: number): number[] {
  const step = [10, 20, 25, 50, 100, 200, 250, 500].find((s) => Math.ceil(hi / s) - Math.floor(lo / s) <= 4) ?? 1000
  const bottom = Math.floor(lo / step) * step
  const top = Math.max(Math.ceil(hi / step) * step, bottom + step)
  return Array.from({ length: Math.round((top - bottom) / step) + 1 }, (_, i) => top - i * step)
}

/** How steep the curve is at each point: smooth, but never past a point's own height (Fritsch and Carlson's way). */
function slopes(ys: number[]): number[] {
  const d = ys.slice(1).map((y, i) => y - ys[i])
  return ys.map((_, i) => {
    if (i === 0) return d[0] ?? 0
    if (i === ys.length - 1) return d[i - 1]
    const a = d[i - 1]
    const b = d[i]
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  })
}

/** The curve through evenly spaced heights, read at `n` places along it. */
export function sampled(ys: number[], n: number): number[] {
  if (ys.length < 2) return Array.from({ length: n }, () => ys[0] ?? 0)
  const m = slopes(ys)
  return Array.from({ length: n }, (_, k) => {
    const x = (k / (n - 1)) * (ys.length - 1)
    const i = Math.min(Math.floor(x), ys.length - 2)
    const t = x - i
    const u = 1 - t
    return ys[i] * u * u * (1 + 2 * t) + ys[i + 1] * t * t * (3 - 2 * t) + m[i] * t * u * u - m[i + 1] * t * t * u
  })
}

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
const MONTH = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' })

/** Dates to put under the line, `most` at the most: where along it (0 to 1), each one only once. */
export function dated(points: RatingPoint[], most: number): { at: number; label: string }[] {
  const last = points.length - 1
  const name = points[last].at - points[0].at > 330 * 86400000 ? MONTH : DAY
  const n = Math.min(most, points.length)
  const out: { at: number; label: string }[] = []
  for (let k = 0; k < n; k++) {
    const i = Math.round((k / (n - 1)) * last)
    const label = name.format(points[i].at)
    if (!out.some((o) => o.label === label)) out.push({ at: i / last, label })
  }
  return out
}
