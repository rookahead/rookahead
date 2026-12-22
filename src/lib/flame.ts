// The streak's fire (/streak), drawn anew each frame: one flame, full round its sides and drawn in to a tip that sways.

/** The days in a row at which the fire grows. */
export const FIRE_STEPS = [1, 7, 30, 100]

/** Which of them a streak has reached. */
export const fireStep = (days: number) => Math.max(0, FIRE_STEPS.filter((s) => days >= s).length - 1)

/** Half the flame's width (0 to 1) at each height (0 the bottom, 1 the tip). */
const SIDE = [[0, 0], [0.03, 0.6], [0.1, 0.88], [0.22, 1], [0.36, 0.98], [0.48, 0.83], [0.6, 0.59], [0.72, 0.37], [0.84, 0.2], [0.93, 0.09], [1, 0]]

/** The side at any height: a smooth curve through the points above. */
function side(u: number): number {
  let i = 0
  while (i < SIDE.length - 2 && u > SIDE[i + 1][0]) i++
  const at = (k: number) => SIDE[Math.max(0, Math.min(SIDE.length - 1, k))]
  const [a, p] = at(i)
  const [b, q] = at(i + 1)
  const [before, o] = at(i - 1)
  const [after, v] = at(i + 2)
  const k = (u - a) / (b - a)
  // The slopes at both ends; the bottom starts steep, so it's round.
  const m = i ? ((q - o) / (b - before)) * (b - a) : (q - p) * 2.2
  const n = ((v - p) / (after - a)) * (b - a)
  const k2 = k * k
  const k3 = k2 * k
  return Math.max(0, (2 * k3 - 3 * k2 + 1) * p + (k3 - 2 * k2 + k) * m + (3 * k2 - 2 * k3) * q + (k3 - k2) * n)
}

const ROWS = 60
const point = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`

/** One flame's outline at a moment (`t`, seconds), standing on (`cx`, `base`). `seed` sets it apart from the others. */
export function flamePath(cx: number, base: number, width: number, height: number, t: number, seed: number): string {
  const left: string[] = []
  const right: string[] = []
  const h = height * (1 + 0.035 * Math.sin(t * 3.3 + seed) + 0.025 * Math.sin(t * 5.9 + seed * 2.3))
  for (let i = 0; i <= ROWS; i++) {
    const u = (1 - Math.cos((Math.PI * i) / ROWS)) / 2
    const y = base - h * u
    const w = side(u)
    // It leans one way and the other, more the higher up, and its edges ripple.
    const x = cx + width * 0.21 * u ** 1.5 * (0.62 * Math.sin(t * 2.2 - u * 4.2 + seed) + 0.38 * Math.sin(t * 3.9 - u * 7 + seed * 1.7))
    const ripple = 0.1 * Math.min(1, u * 2.2) * w
    left.push(point(x - (width / 2) * (w + ripple * Math.sin(t * 4.4 - u * 8.5 + seed)), y))
    right.push(point(x + (width / 2) * (w + ripple * Math.sin(t * 4.9 - u * 7.6 + seed + 2.4)), y))
  }
  return `M${[...left, ...right.reverse()].join('L')}Z`
}

/** The little squares that rise off the fire and go out. */
export function embersPath(cx: number, base: number, width: number, height: number, t: number, many: number): string {
  let d = ''
  for (let i = 0; i < many; i++) {
    const p = (t * (0.26 + (i % 4) * 0.05) + i * 0.618) % 1
    const x = cx + Math.sin(i * 2.4) * width * (0.4 + 0.1 * p) + Math.sin(t * 3 + i) * 5
    const y = base - height * 0.5 - p * height * (0.5 + 0.1 * (i % 3))
    const size = (6.4 - (i % 3) * 1.2) * (1 - p) * Math.min(1, p * 7)
    const c = Math.cos(t * 1.6 + i) * size
    const s = Math.sin(t * 1.6 + i) * size
    d += `M${point(x + c, y + s)}L${point(x - s, y + c)}L${point(x - c, y - s)}L${point(x + s, y - c)}Z`
  }
  return d
}
