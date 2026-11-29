import { expect, it } from 'vitest'
import { CHANGES } from './pieceOutlines'

type Point = [number, number]
const points = (from: readonly number[], to: readonly number[], t: number) => {
  const out: Point[] = []
  for (let i = 0; i < from.length; i += 2) out.push([from[i] + (to[i] - from[i]) * t, from[i + 1] + (to[i + 1] - from[i + 1]) * t])
  return out
}
const side = (a: Point, b: Point, c: Point) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

/** Whether any two of a closed outline's edges cross. */
function folds(p: Point[]) {
  for (let i = 0; i < p.length; i++)
    for (let j = i + 2; j < p.length; j++) {
      if (i === 0 && j === p.length - 1) continue
      const [a, b, c, d] = [p[i], p[i + 1], p[j], p[(j + 1) % p.length]]
      if (side(a, b, c) * side(a, b, d) < -1e-9 && side(c, d, a) * side(c, d, b) < -1e-9) return true
    }
  return false
}

it('matches the two outlines of every change point for point', () => {
  expect(CHANGES).toHaveLength(6)
  for (const { from, to } of CHANGES) expect(to).toHaveLength(from.length)
})

it('never folds over itself on the way from one piece to the next', () => {
  for (const { from, to } of CHANGES) for (let t = 0; t <= 1; t += 0.05) expect(folds(points(from, to, t))).toBe(false)
})
