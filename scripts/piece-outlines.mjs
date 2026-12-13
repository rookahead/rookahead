// Rookahead's six white pieces as outlines for PieceMorph.tsx (src/lib/pieceOutlines.ts), from the Contour drawings.
// Run by build-pieces.mjs, so the search's piece is always the board's.
import fs from 'node:fs'
import path from 'node:path'

const ORDER = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king']
/** The drawings' 64 grid to the outlines' 45. */
const SCALE = 45 / 64
const MIDDLE = 22.5
/** Where the foot, the same on every piece, ends. */
const FOOT_TOP = 34.6
/** Points a change has: along half the foot, and up one side. */
const FOOT = 10
const HALF = 100

const along = (line) => {
  const at = [0]
  for (let i = 1; i < line.length; i++) at.push(at[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]))
  return at
}
const between = (a, b, f) => a.map((v, k) => v + (b[k] - v) * f)
/** `n` points evenly along a line (`at`: how far along it each of its own is), its last point left out. */
const even = (line, n, at = along(line)) => {
  const out = []
  let k = 0
  for (let i = 0; i < n; i++) {
    const t = (at.at(-1) * i) / n
    while (at[k + 1] < t) k++
    out.push(between(line[k], line[k + 1], (t - at[k]) / (at[k + 1] - at[k] || 1)))
  }
  return out
}

/** A point `t` of the way along an upright oval's arc (radii `r` and `ry`, `large` and `sweep` as in a path) from p to q. */
function arc(p, q, r, ry, large, sweep, t) {
  // As a round one, with the heights stretched to match.
  if (ry !== r) {
    const tall = r / ry
    const [x, y] = arc([p[0], p[1] * tall], [q[0], q[1] * tall], r, r, large, sweep, t)
    return [x, y / tall]
  }
  const [dx, dy] = [q[0] - p[0], q[1] - p[1]]
  const half = Math.hypot(dx, dy) / 2
  const out = (Math.sqrt(Math.max(0, r * r - half * half)) / (2 * half)) * (large === sweep ? -1 : 1)
  const [cx, cy] = [(p[0] + q[0]) / 2 - dy * out, (p[1] + q[1]) / 2 + dx * out]
  const a = Math.atan2(p[1] - cy, p[0] - cx)
  let turn = Math.atan2(q[1] - cy, q[0] - cx) - a
  if (sweep && turn < 0) turn += 2 * Math.PI
  if (!sweep && turn > 0) turn -= 2 * Math.PI
  return [cx + Math.max(r, half) * Math.cos(a + turn * t), cy + Math.max(r, half) * Math.sin(a + turn * t)]
}

/** A drawing's path (M, L, H, V, Q, C, A and Z, absolute) as a closed run of close points. */
function points(d) {
  const out = []
  let now = [0, 0]
  let start = now
  for (const [, letter, rest] of d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
    const n = (rest.match(/-?\d*\.?\d+/g) ?? []).map(Number)
    const size = { M: 2, L: 2, H: 1, V: 1, Q: 4, C: 6, A: 7, Z: 0 }[letter]
    if (size === undefined) throw new Error(`can't follow "${letter}" in a piece's path`)
    for (let i = 0; i < Math.max(1, size && n.length / size); i++) {
      const v = n.slice(i * size, (i + 1) * size)
      const to = letter === 'Z' ? start : letter === 'H' ? [v[0], now[1]] : letter === 'V' ? [now[0], v[0]] : v.slice(-2)
      if (letter === 'M' && !i) {
        now = start = to
        continue
      }
      if (letter === 'A') {
        if (v[2]) throw new Error("can't follow a tilted arc")
        for (let s = 0; s < 200; s++) out.push(arc(now, to, v[0], v[1], v[3], v[4], s / 200))
        now = to
        continue
      }
      const bend = [now, ...(size > 2 ? [v.slice(0, 2)] : []), ...(size > 4 ? [v.slice(2, 4)] : []), to]
      for (let s = 0; s < 200; s++) {
        let p = bend
        while (p.length > 1) p = p.slice(1).map((q, k) => between(p[k], q, s / 200))
        out.push(p[0])
      }
      now = to
    }
  }
  return even([...out, out[0]].map((p) => p.map((v) => v * SCALE)), 3000)
}

/** A piece in four: half the foot, up the left side to its tip, down the right, and the rest of the foot. */
function parts(role, dir) {
  const d = /<path id="silhouette" d="([^"]+)"/.exec(fs.readFileSync(path.join(dir, `white-${role}.svg`), 'utf8'))?.[1]
  if (!d) throw new Error(`no silhouette in white-${role}.svg`)
  let line = points(d)
  // From the middle of the foot, to the left first.
  const nearest = (test) => line.reduce((best, p, i) => (best < 0 || test(p) < test(line[best]) ? i : best), -1)
  const from = nearest((p) => Math.abs(p[0] - MIDDLE) - (p[1] > FOOT_TOP + 2 ? 100 : 0))
  line = [...line.slice(from), ...line.slice(0, from)]
  if (line[20][0] > line[0][0]) line = [line[0], ...line.slice(1).reverse()]
  // The knight's tip is its ear; the others' is where the middle line leaves them (the queen's is between her points).
  const tip = role === 'knight' ? nearest((p) => p[1]) : nearest((p) => (Math.abs(p[0] - MIDDLE) < 0.06 ? p[1] : 100))
  const up = line.findIndex((p) => p[1] < FOOT_TOP)
  const down = line.findLastIndex((p) => p[1] < FOOT_TOP)
  return { footLeft: line.slice(0, up + 1), left: line.slice(up, tip + 1), right: line.slice(tip, down + 1), footRight: [...line.slice(down), line[0]] }
}

/** Two lines matched by walking both at once, never back, the cheapest way: so a notch meets a notch and a tip a tip. */
function match(a, b, n, step, turn) {
  const N = 150
  const A = [...even(a, N), a.at(-1)]
  const B = [...even(b, N), b.at(-1)]
  const heading = (line) =>
    line.map((_, i) => {
      const p = line[Math.max(0, i - 2)]
      const q = line[Math.min(N, i + 2)]
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
      return [(q[0] - p[0]) / d, (q[1] - p[1]) / d]
    })
  const hA = heading(A)
  const hB = heading(B)
  const total = A.map(() => new Float64Array(N + 1).fill(1e9))
  const came = A.map(() => new Uint8Array(N + 1))
  for (let i = 0; i <= N; i++)
    for (let j = 0; j <= N; j++) {
      const cost = Math.hypot(A[i][0] - B[j][0], A[i][1] - B[j][1]) + turn * (1 - (hA[i][0] * hB[j][0] + hA[i][1] * hB[j][1]))
      if (!i && !j) {
        total[0][0] = cost
        continue
      }
      const ways = [i && j ? total[i - 1][j - 1] : 1e9, i ? total[i - 1][j] + step : 1e9, j ? total[i][j - 1] + step : 1e9]
      const way = ways.indexOf(Math.min(...ways))
      total[i][j] = ways[way] + cost
      came[i][j] = way
    }
  const walk = [[...A[N], ...B[N]]]
  for (let i = N, j = N; i || j; ) {
    const way = came[i][j]
    if (way !== 2) i--
    if (way !== 1) j--
    walk.unshift([...A[i], ...B[j]])
  }
  const at = [0]
  for (let k = 1; k < walk.length; k++) {
    const [p, q] = [walk[k - 1], walk[k]]
    at.push(at[k - 1] + Math.hypot(q[0] - p[0], q[1] - p[1]) + Math.hypot(q[2] - p[2], q[3] - p[3]))
  }
  return even(walk, n, at)
}

const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
/** Whether a closed outline crosses itself. */
function folds(line) {
  for (let i = 0; i < line.length; i++)
    for (let j = i + 2; j < line.length; j++) {
      if (!i && j === line.length - 1) continue
      const [a, b, c, d] = [line[i], line[i + 1], line[j], line[(j + 1) % line.length]]
      if (side(a, b, c) * side(a, b, d) < -1e-9 && side(c, d, a) * side(c, d, b) < -1e-9) return true
    }
  return false
}

/** One piece into the next: the first matching whose shape never folds over itself on the way. */
function change(a, b, name) {
  const feet = (x, y) => even(x, FOOT).map((p, k) => [...p, ...even(y, FOOT)[k]])
  for (const turn of [5, 3, 8, 2])
    for (const step of [0.6, 1, 1.5, 2.5, 4, 7]) {
      const all = [...feet(a.footLeft, b.footLeft), ...match(a.left, b.left, HALF, step, turn), ...match(a.right, b.right, HALF, step, turn), ...feet(a.footRight, b.footRight)].map((p) => p.map((v) => +v.toFixed(1)))
      const steps = Array.from({ length: 81 }, (_, s) => s / 80)
      if (!steps.some((t) => folds(all.map((p) => [p[0] + (p[2] - p[0]) * t, p[1] + (p[3] - p[1]) * t])))) return all
    }
  throw new Error(`${name} folds over itself whichever way it's matched`)
}

export function buildOutlines(root) {
  const dir = path.join(root, 'scripts/pieces/contour')
  const pieces = ORDER.map((role) => parts(role, dir))
  let ts = `// Rookahead's six pieces as outlines, for the opponent search (PieceMorph.tsx): the Contour drawings' silhouettes on a
// 45 x 45 grid. Each change, from one piece to the next, has its own two outlines, point for point (x, y, x, y, ...),
// clockwise from the middle of the foot, matched so a notch meets a notch and a tip meets a tip and the shape never
// folds over itself on the way (the test checks). Built by scripts/build-pieces.mjs (piece-outlines.mjs).

export const CHANGES: readonly { from: readonly number[]; to: readonly number[] }[] = [
`
  ORDER.forEach((role, i) => {
    const next = (i + 1) % ORDER.length
    const all = change(pieces[i], pieces[next], `${role} to ${ORDER[next]}`)
    ts += `  // ${role} to ${ORDER[next]}\n  {\n    from: [${all.flatMap((p) => p.slice(0, 2)).join(', ')}],\n    to: [${all.flatMap((p) => p.slice(2)).join(', ')}],\n  },\n`
  })
  fs.writeFileSync(path.join(root, 'src/lib/pieceOutlines.ts'), ts + ']\n')
  return ts.length
}
