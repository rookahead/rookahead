// What kind of mistake a move was, from what its review saved: the scores and the first moves of the engine's lines.
// No engine. Fix your mistakes counts them by type, and you can clear a type you don't want to practise.
import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js'
import { attackersOf, boardOf, other, type Side } from './ideas'
import type { Score } from './uci'

/** In the order they're listed. */
export const MISTAKE_TYPES = ['missedMate', 'missedTactic', 'gavePiece', 'intoMate', 'positional'] as const
export type MistakeType = (typeof MISTAKE_TYPES)[number]

export const MISTAKE_NAMES: Record<MistakeType, string> = {
  missedMate: 'Missed mate',
  missedTactic: 'Missed tactic',
  gavePiece: 'Gave away a piece',
  intoMate: 'Walked into mate',
  positional: 'Positional',
}

/** How much of a line is read: what a review saves of each (regrade.ts). */
const PLIES = 4
/** Won or lost when the lines show this much, in pawns. */
const PIECE = 2
/** A tactic that wins later than the lines go: the best move's score is this far over the material on the board, */
const AHEAD = 3
/** and the move you played threw this much of it away. */
const SWING = 2

const VALUES: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const play = (chess: Chess, uci: string): Move => chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
const worth = (m: Move) => (m.captured ? VALUES[m.captured] : 0) + (m.promotion ? VALUES[m.promotion] - 1 : 0)

/** The score says `side` has a mate coming. */
const mates = (score: Score, side: Side) => score.type === 'mate' && score.value !== 0 && score.value > 0 === (side === 'w')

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

/** `side`'s material lead on the board, in pawns. */
const lead = (fen: string, side: Side) => Object.values(boardOf(fen)).reduce((n, p) => n + (p.color === side ? 1 : -1) * VALUES[p.type], 0)

export interface MistakeFacts {
  /** The position before your move. */
  fen: string
  played: string
  /** The engine's best line there, and its line after the move you played (one move each on older reviews). */
  best: string[]
  reply: string[]
  /** White POV. */
  bestScore: Score
  playedScore: Score
}

export function mistakeType({ fen, played, best, reply, bestScore, playedScore }: MistakeFacts): MistakeType {
  const side = fen.split(' ')[1] as Side
  if (mates(bestScore, side)) return 'missedMate'
  if (mates(playedScore, other(side))) return 'intoMate'
  if (won(fen, best, side) >= PIECE) return 'missedTactic'
  const after = new Chess(fen)
  const taken = worth(play(after, played))
  if (taken + won(after.fen(), reply, side) <= -PIECE) return 'gavePiece'
  // Any mate left in these scores was there before and after the move.
  if (bestScore.type === 'cp' && playedScore.type === 'cp') {
    const pawns = (s: Score) => (side === 'w' ? s.value : -s.value) / 100
    if (pawns(bestScore) - lead(fen, side) >= AHEAD && pawns(bestScore) - pawns(playedScore) >= SWING) return 'missedTactic'
  }
  return 'positional'
}

/** A count that fits beside its words however long it gets: 53, 1,284, 12.8K, 1M. */
export const countText = (n: number) =>
  n < 10_000 ? n.toLocaleString('en-US') : new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: n < 100_000 ? 1 : 0 }).format(n)
