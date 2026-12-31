// Endgames you let slip: a won one that became a draw, or a drawn one you lost, where only one move kept it. And the few
// words that say why: what your move allowed, then what the right one does. Read from the board and the engine's lines.
import { Chess, type Move, type Square } from 'chess.js'
import { attacksFrom, boardOf, other, type Board, type Side } from './ideas'
import type { Color } from './evaluation'
import type { Score } from './uci'

/** What there was to keep. */
export type EndgameGoal = 'win' | 'draw'

/** The most pieces, kings and pawns aside, for both sides together. */
const MAX_PIECES = 4
/** Centipawns for the side to move: won from here up, and level within this much of nothing. */
const WON = 250
const LEVEL = 80
/** A mate this near is one you walked into, not an endgame. */
const QUICK_MATE = 3

const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const file = (s: Square) => s.charCodeAt(0) - 97
const rank = (s: Square) => Number(s[1])
const steps = (a: Square, b: Square) => Math.max(Math.abs(file(a) - file(b)), Math.abs(rank(a) - rank(b)))

/** A score for `color`, in centipawns (a mate is 10,000). */
export function forSide(score: Score, color: Color): number {
  const v = score.type === 'mate' ? (score.value > 0 ? 10_000 : -10_000) : score.value
  return color === 'white' ? v : -v
}

export const isEndgame = (fen: string) => (fen.split(' ')[0].match(/[nbrq]/gi) ?? []).length <= MAX_PIECES

/** Does a move with this score keep it? */
export const keeps = (goal: EndgameGoal, score: Score, color: Color) => (goal === 'win' ? forSide(score, color) >= WON : forSide(score, color) > -LEVEL)

/** What was thrown away, if the position was an endgame with one move that kept it. Scores are White's. */
export function endgameGoal(fen: string, color: Color, best: Score, second: Score | undefined, played: Score): EndgameGoal | null {
  // In check there's little to choose from.
  if (!isEndgame(fen) || new Chess(fen).inCheck()) return null
  const [had, left] = [forSide(best, color), forSide(played, color)]
  const goal = had >= WON ? 'win' : Math.abs(had) < LEVEL ? 'draw' : null
  if (!goal || (goal === 'win' ? left >= LEVEL : left > -WON)) return null
  if (played.type === 'mate' && Math.abs(played.value) <= QUICK_MATE) return null
  // A forced move is no puzzle, and with a second way to keep it any careful move would do.
  if (!second || keeps(goal, second, color)) return null
  return goal
}

const play = (chess: Chess, uci: string): Move | null => {
  try {
    return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  } catch {
    return null
  }
}

function movesOf(fen: string, line: string[]): Move[] {
  const chess = new Chess(fen)
  const out: Move[] = []
  for (const uci of line) {
    const m = play(chess, uci)
    if (!m) break
    out.push(m)
  }
  return out
}

const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

/** What came of a move, as far as the engine's line shows it. `what`: the piece lost. */
export interface Allowed {
  kind: 'piece' | 'material' | 'through' | 'mate' | 'king' | 'pawn' | 'lastPawn' | 'stalemate' | 'plain'
  what?: string
}

/** What the move you played allowed: `reply` is the engine's line after it. */
export function whatItAllowed(goal: EndgameGoal, fen: string, played: string, reply: string[], score: Score): Allowed {
  const me = fen.split(' ')[1] as Side
  const line = movesOf(fen, [played, ...reply.slice(0, 13)])
  const theirs = line.filter((m) => m.color !== me)
  const lead = (n: number) => line.slice(0, n).reduce((sum, m) => sum + (m.captured ? VALUES[m.captured] : 0) * (m.color === me ? 1 : -1), 0)
  const queens = line.findIndex((m) => m.promotion && m.color !== me)
  const mine = line.findIndex((m) => m.promotion && m.color === me)
  const end = new Chess(line.at(-1)?.after ?? fen)
  if (goal === 'win' && end.isStalemate()) return { kind: 'stalemate' }
  if (lead(5) <= -2 && (queens < 0 || queens > 4)) {
    const lost = line.slice(0, 5).filter((m) => m.captured && m.captured !== 'p')
    return lost.length === 1 && lost[0].color !== me ? { kind: 'piece', what: NAMES[lost[0].captured!] } : { kind: 'material' }
  }
  if (queens >= 0 && (mine < 0 || mine > queens)) return { kind: 'through' }
  if (score.type === 'mate' && goal === 'draw') return { kind: 'mate' }
  const board = boardOf(end.fen())
  if (goal === 'win' && theirs.some((m) => m.captured === 'p') && !pawnsOf(board, me).length) return { kind: 'lastPawn' }
  if (theirs.filter((m) => m.piece === 'k' && m.captured === 'p').length >= 2) return { kind: 'king' }
  if (lead(7) <= -1) return { kind: 'pawn' }
  return { kind: 'plain' }
}

/** The same in words, said while your move is on the board. */
export function allowedWords(goal: EndgameGoal, { kind, what }: Allowed): string {
  const decides = goal === 'win' ? 'and the win goes with it' : 'and that decides it'
  switch (kind) {
    case 'piece':
      return `It loses the ${what}.`
    case 'material':
      return `It loses material, ${decides}.`
    case 'through':
      return 'It lets their pawn through.'
    case 'mate':
      return 'It lets them force mate.'
    case 'king':
      return 'It lets their king in, and your pawns fall.'
    case 'pawn':
      return `It loses a pawn, ${decides}.`
    case 'lastPawn':
      return 'It loses your last pawn. Nothing left to queen.'
    case 'stalemate':
      return "It's stalemate in the end."
    case 'plain':
      return goal === 'win' ? 'It turns a win into a draw.' : 'It turns a draw into a loss.'
  }
}

const kingOf = (b: Board, side: Side) => (Object.keys(b) as Square[]).find((s) => b[s]?.type === 'k' && b[s]!.color === side)!
const pawnsOf = (b: Board, side: Side) => (Object.keys(b) as Square[]).filter((s) => b[s]?.type === 'p' && b[s]!.color === side)
/** No enemy pawn in front of it, on its file or beside it. */
const passed = (b: Board, s: Square, side: Side) => pawnsOf(b, other(side)).every((p) => Math.abs(file(p) - file(s)) > 1 || (side === 'w' ? rank(p) <= rank(s) : rank(p) >= rank(s)))
const toQueen = (s: Square, side: Side) => (side === 'w' ? 8 - rank(s) : rank(s) - 1)

/** Can the king of the side that has just moved catch this passed pawn by itself? */
function catches(king: Square, pawn: Square, side: Side): boolean {
  const end = (pawn[0] + (side === 'w' ? '8' : '1')) as Square
  const first = rank(pawn) === (side === 'w' ? 2 : 7) ? 1 : 0
  return steps(king, end) <= toQueen(pawn, side) - first
}

/** What the right move does, in one sentence: what it's for when the board shows it, else that it stops what yours allowed. */
export function whyItKeeps(goal: EndgameGoal, fen: string, line: string[], allowed: Allowed, score: Score): string {
  const moves = movesOf(fen, line)
  const [m, ...rest] = moves
  if (!m) return ''
  const me = m.color as Side
  const them = other(me)
  const [was, is] = [boardOf(m.before), boardOf(m.after)]
  const onlyPawns = (b: Board) => Object.values(b).every((x) => !x || x.type === 'k' || x.type === 'p')
  const pawnEnding = onlyPawns(is)
  const result = goal === 'win' ? 'won' : 'a draw'
  const [king, theirs] = [kingOf(is, me), kingOf(is, them)]
  const after = new Chess(m.after)
  if (after.isStalemate()) return "Stalemate. That's a draw."
  if (after.isInsufficientMaterial()) return "There's nothing left to mate with. It's a draw."
  if (pawnEnding && !onlyPawns(was)) return `The last pieces come off, and the pawns alone are ${result}.`
  const swapped = rest[0]?.to === m.to && rest[0].captured && (onlyPawns(boardOf(rest[0].after)) || (rest[1]?.to === m.to && onlyPawns(boardOf(rest[1].after))))
  if (!pawnEnding && swapped) return `Trade the last pieces. The pawns alone are ${result}.`
  const running = pawnsOf(is, them).filter((s) => passed(is, s, them))
  const queened = (side: Side) => rest.some((x) => x.color === side && x.promotion)
  if (m.piece === 'k' && pawnEnding && !m.captured) {
    if (!queened(them) && running.some((s) => catches(king, s, them) && !catches(m.from as Square, s, them))) return 'The king is just in time to catch the pawn.'
    const facing = (file(king) === file(theirs) && Math.abs(rank(king) - rank(theirs)) === 2) || (rank(king) === rank(theirs) && Math.abs(file(king) - file(theirs)) === 2)
    if (facing) return 'The kings stand face to face, and theirs has to step aside.'
    if (goal === 'win' && queened(me) && pawnsOf(is, me).some((s) => passed(is, s, me) && steps(s, king) === 1)) return 'The king walks with the pawn and clears the way.'
  }
  if (m.piece === 'k' && !queened(them) && running.some((s) => file(s) === file(king) && steps(s, king) === 1 && toQueen(king, them) < toQueen(s, them))) return 'The king stands in front of the pawn. It goes nowhere.'
  if (m.promotion) return goal === 'win' ? 'A new queen, and they have nothing against it.' : 'A new queen, just in time.'
  if (m.piece === 'p' && !m.captured && passed(is, m.to as Square, me) && queened(me)) return goal === 'win' ? 'The pawn runs, and nobody catches it.' : 'Your own pawn runs too, just fast enough.'
  if (m.captured === 'p' && passed(was, m.to as Square, them) && toQueen(m.to as Square, them) <= 3) return 'That pawn was the danger. Now it’s gone.'
  if (m.piece === 'r' && !queened(them)) {
    const pawn = [...running, ...pawnsOf(is, me).filter((s) => passed(is, s, me))].find((s) => {
      const side = is[s]!.color
      return file(s) === file(m.to as Square) && (side === 'w' ? rank(m.to as Square) < rank(s) : rank(m.to as Square) > rank(s)) && attacksFrom(is, m.to as Square).includes(s)
    })
    if (pawn) return is[pawn]!.color === me ? 'The rook goes behind your pawn and pushes it on.' : 'The rook goes behind their pawn and holds it.'
  }
  const checks = moves.filter((x) => x.color === me).slice(0, 3)
  if (goal === 'draw' && checks.length === 3 && checks.every((x) => x.san.includes('+'))) return 'Keep checking. Their king never gets away.'
  // Nobody can do anything: said only when the line shows it.
  const quiet = moves.length >= 8 && moves.every((x) => !x.captured && !x.promotion && x.piece !== 'p') && !moves.some((x) => x.san.includes('+'))
  if (goal === 'draw' && quiet) return "There's nothing to win here, so you just wait."
  const lead = moves.slice(0, 9).reduce((sum, x) => sum + (x.captured ? VALUES[x.captured] : 0) * (x.color === me ? 1 : -1), 0)
  if (allowed.kind === 'through' && !queened(them)) return `Their pawn is stopped, and it's ${goal === 'win' ? 'still won' : 'a draw'}.`
  if (allowed.kind === 'piece' && lead >= 0 && !moves.some((x) => x.color === them && x.captured && NAMES[x.captured] === allowed.what)) return `The ${allowed.what} is safe, and it's ${goal === 'win' ? 'still won' : 'a draw'}.`
  if (allowed.kind === 'king' && !moves.some((x) => x.color === them && x.piece === 'k' && x.captured)) return 'Their king stays out.'
  const eaten = (side: Side) => moves.filter((x) => x.color === side && x.piece === 'k' && x.captured === 'p').length
  if (goal === 'draw' && eaten(them) && eaten(me) && lead >= 0 && !queened(them)) return 'Their king takes a pawn, and yours takes one back. It stays a draw.'
  if ((allowed.kind === 'pawn' || allowed.kind === 'lastPawn') && lead >= 0) return `You keep your pawn, and the ${goal} with it.`
  if (allowed.kind === 'material' && lead >= 0) return `You lose nothing, and it's ${goal === 'win' ? 'still won' : 'a draw'}.`
  if (allowed.kind === 'mate' && score.type !== 'mate') return "The mate is gone, and it's a draw."
  return goal === 'win' ? "It's still won." : "It's a draw, and that's the most there is."
}
