// Which of your mistakes make a puzzle: a mate you missed, a move that won material by force, or an endgame where one move
// kept the win or the draw. A quiet better move never becomes one: its answer doesn't show on the board. From what a review saved, no engine.
import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js'
import { endgameGoal } from './endgame'
import { attackersOf, boardOf, other, type Side } from './ideas'
import { clearMate, tacticEnd } from './mistakeLine'
import type { Score } from './uci'

/** In the order they're listed. */
export const MISTAKE_TYPES = ['missedMate', 'missedTactic', 'endgame'] as const
export type MistakeType = (typeof MISTAKE_TYPES)[number]

/** What the puzzles from your games are called, everywhere. */
export const MISTAKES_NAME = 'Second chance'

export const MISTAKE_NAMES: Record<MistakeType, string> = {
  missedMate: 'Missed mates',
  missedTactic: 'Missed tactics',
  endgame: 'Endgames',
}

/** How much of a line is read when that's all a review kept of it (regrade.ts). */
const PLIES = 4
/** Won when the line shows this much, in pawns, over what the move you played won. */
const PIECE = 2

const VALUES: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const play = (chess: Chess, uci: string): Move => chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
const worth = (m: Move) => (m.captured ? VALUES[m.captured] : 0) + (m.promotion ? VALUES[m.promotion] - 1 : 0)

/** What a line wins for `side`, in pawns. One that's cut short on a capture they can take back counts the piece as lost. */
function won(fen: string, line: string[], side: Side): number {
  const chess = new Chess(fen)
  const signed = (m: Move, n: number) => (m.color === side ? n : -n)
  let net = 0
  let last: Move | undefined
  for (const uci of line.slice(0, PLIES)) {
    try {
      last = play(chess, uci)
    } catch {
      break
    }
    net += signed(last, worth(last))
  }
  if (line.length < PLIES && last?.captured && attackersOf(boardOf(chess.fen()), last.to as Square, other(last.color)).length) net -= signed(last, VALUES[last.promotion ?? last.piece])
  return net
}

export interface MistakeFacts {
  /** The position before your move. */
  fen: string
  played: string
  /** The engine's best line there, and its line after the move you played (one move each on older reviews). */
  best: string[]
  reply: string[]
  /** White POV: with the best move, with the second best (if it's known), and after yours. */
  bestScore: Score
  second?: Score
  playedScore: Score
}

/** Null for the ones that don't make a puzzle. */
export function mistakeType({ fen, played, best, reply, bestScore, second, playedScore }: MistakeFacts): MistakeType | null {
  const side = fen.split(' ')[1] as Side
  const color = side === 'w' ? 'white' : 'black'
  if (clearMate(fen, bestScore, color, best)) return 'missedMate'
  const goal = endgameGoal(fen, color, bestScore, second, playedScore)
  // Pawns won on the way in a drawn endgame are no tactic.
  if (goal === 'draw') return 'endgame'
  const missed = Math.max(won(fen, best, side), best.length > PLIES ? tacticEnd(fen, color, best).gain : 0)
  if (missed >= PIECE) {
    const after = new Chess(fen)
    const taken = worth(play(after, played))
    if (missed - (taken + won(after.fen(), reply, side)) >= PIECE) return 'missedTactic'
  }
  return goal ? 'endgame' : null
}

/** A count that fits beside its words however long it gets: 53, 1,284, 12.8K, 1M. */
export const countText = (n: number) =>
  n < 10_000 ? n.toLocaleString('en-US') : new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: n < 100_000 ? 1 : 0 }).format(n)
