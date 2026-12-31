// What a missed tactic was called, read from the line that wins. Said once the puzzle is over. Only names that are right
// when they're said (against 1,300 labelled puzzles: fork 93%, discovered attack 98%, skewer 85%, pin 78%).
import { Chess, type Move, type Square } from 'chess.js'
import { attackersOf, attacksFrom, boardOf, other, pins, VALUES, type Side } from './ideas'

const play = (chess: Chess, uci: string): Move => chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
interface Step {
  before: string
  after: string
  m: Move
}

function stepsOf(fen: string, line: string[]): Step[] {
  const chess = new Chess(fen)
  const steps: Step[] = []
  for (const uci of line) {
    const before = chess.fen()
    let m: Move
    try {
      m = play(chess, uci)
    } catch {
      break
    }
    steps.push({ before, after: chess.fen(), m })
  }
  return steps
}

const CHECKS: [string, (s: Step, reply: Step | undefined, next: Step | undefined, me: Side) => boolean][] = [
  [
    'Fork',
    (s, reply, next) => {
      if (took(s, reply) || next?.m.from !== s.m.to || !piece(next)) return false
      // The king, or a piece worth more or unguarded: two of those at once, and one of them falls.
      const b = boardOf(s.after)
      const them = b[s.m.to] && other(b[s.m.to]!.color)
      const hit = attacksFrom(b, s.m.to).filter((q) => b[q]?.color === them && b[q]!.type !== 'p' && (b[q]!.type === 'k' || VALUES[b[q]!.type] > VALUES[b[s.m.to]!.type] || !attackersOf(b, q, them!).length))
      return hit.length >= 2 && hit.includes(next.m.to)
    },
  ],
  [
    'Discovered attack',
    (s, reply, next) => {
      if (took(s, reply) || !next?.m.captured || next.m.from === s.m.to || !'brq'.includes(next.m.piece)) return false
      const [was, is] = [boardOf(s.before), boardOf(s.after)]
      return Boolean(was[next.m.from]) && !attacksFrom(was, next.m.from).includes(next.m.to) && attacksFrom(is, next.m.from).includes(next.m.to)
    },
  ],
  [
    'Pin',
    (s, reply, next, me) => {
      const b = boardOf(s.after)
      const held = pins(b).filter((p) => b[p.pinner]!.color === me && (b[p.behind]!.type === 'k' || VALUES[b[p.behind]!.type] > VALUES[b[p.pinned]!.type]))
      // The piece you take can't leave, or it was the only one guarding the square you went to.
      return held.some(
        (p) =>
          (next?.m.to === p.pinned && piece(next) && reply?.m.to !== s.m.to) ||
          (b[p.behind]!.type === 'k' && attacksFrom(b, p.pinned).includes(s.m.to) && attackersOf(b, s.m.to, other(me)).every((a) => a === p.pinned)),
      )
    },
  ],
  [
    'Skewer',
    (s, reply, next) => {
      if (took(s, reply) || !reply || !next || !piece(next) || next.m.from !== s.m.to || !'brq'.includes(next.m.piece)) return false
      const b = boardOf(s.after)
      const front = reply.m.piece === 'k' || VALUES[reply.m.piece] >= VALUES[next.m.captured!]
      return front && attacksFrom(b, s.m.to).includes(reply.m.from) && !attacksFrom(b, s.m.to).includes(next.m.to)
    },
  ],
  ['Promotion', (s) => Boolean(s.m.promotion)],
]

const piece = (s: Step | undefined): boolean => Boolean(s?.m.captured && s.m.captured !== 'p')
const took = (s: Step, reply: Step | undefined) => reply?.m.to === s.m.to && Boolean(reply.m.captured)

/** The theme of a line that wins material: "Fork", "Pin", …; "Free piece" when it's simply there to take, empty when it has no name. */
export function tacticTheme(fen: string, line: string[]): string {
  const steps = stepsOf(fen, line)
  if (!steps.length) return ''
  const me = steps[0].m.color as Side
  if (piece(steps[0]) && !attackersOf(boardOf(steps[0].before), steps[0].m.to as Square, other(me)).length) return 'Free piece'
  for (const [name, is] of CHECKS) for (let i = 0; i < steps.length; i += 2) if (is(steps[i], steps[i + 1], steps[i + 2], me)) return name
  return ''
}
