// The positions the Get started page plays: each one as piece → square, so a piece keeps its name from move to move and
// glides. Worked out from the moves as the page opens.
import { Chess, type Square } from 'chess.js'
import type { MoveClass } from '../../lib/classify'

/** Each piece's id, its colour, role and first square ("wpe2"), to where it stands. */
export type Places = Record<string, string>

export interface Shown {
  at: Places
  from?: string
  to?: string
  san?: string
  /** The king in check, or mated. */
  check?: string
  mate?: boolean
  /** The app's own verdict on the move. */
  cls?: MoveClass
}

export interface Line {
  /** The id's colour and role: "white pawn". */
  kinds: Record<string, string>
  positions: Shown[]
}

const ROLE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' } as const

export function playLine(moves: string, fen?: string, verdicts: MoveClass[] = []): Line {
  const chess = new Chess(fen)
  const at: Places = {}
  const kinds: Record<string, string> = {}
  for (const p of chess.board().flat()) {
    if (!p) continue
    const id = p.color + p.type + p.square
    at[id] = p.square
    kinds[id] = `${p.color === 'w' ? 'white' : 'black'} ${ROLE[p.type]}`
  }
  const on = (square: string) => Object.keys(at).find((id) => at[id] === square)
  const positions: Shown[] = [{ at: { ...at } }]
  moves.split(' ').forEach((san, i) => {
    const m = chess.move(san)
    const taken = on(m.to)
    if (taken) delete at[taken]
    at[on(m.from)!] = m.to
    if (m.isKingsideCastle() || m.isQueensideCastle()) {
      const [a, b] = m.isKingsideCastle() ? ['h', 'f'] : ['a', 'd']
      at[on(a + m.to[1])!] = b + m.to[1]
    }
    positions.push({
      at: { ...at },
      from: m.from,
      to: m.to,
      san: m.san,
      check: chess.isCheck() ? (chess.findPiece({ type: 'k', color: chess.turn() })[0] as Square) : undefined,
      mate: chess.isCheckmate(),
      cls: verdicts[i],
    })
  })
  return { kinds, positions }
}

/** Paul Morphy against the Duke of Brunswick and Count Isouard, Paris 1858, with our own review of it. */
const OPERA_VERDICTS = (
  'book book book book book book book good best best best inaccuracy best good good best best mistake brilliant inaccuracy best best best ' +
  'excellent best excellent great good best good brilliant forced great'
).split(' ') as MoveClass[]

export const OPERA = playLine(
  'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#',
  undefined,
  OPERA_VERDICTS,
)

/** White's winning chances after each move of it, 0 to 1: the review's numbers, in pawns. */
export const OPERA_CHANCES = [
  0, 0.25, 0.25, 0.25, 0.56, 0.56, 1.19, 1.07, 1.42, 1.42, 1.42, 1.42, 2.66, 2.66, 3.04, 2.7, 2.7, 2.7, 4.59, 4.59, 7.01, 7.01, 7.01, 7.01, 7.2, 7.2, 7.76, 7.76,
  11.85, 11.85, 99, 99, 99, 99,
].map((pawns) => 1 / (1 + Math.exp(-0.368 * pawns)))

/** The puzzle to try: Lichess's XVIv9, mate in two. */
const PUZZLE_FEN = '7k/1p4pp/p2rb3/4N3/8/P3n3/1PP3PP/5RK1 w - - 0 29'
export const PUZZLE = playLine('Rf8+ Bg8 Nf7#', PUZZLE_FEN)

/** Where each of your pieces can go in the puzzle, at each of your two moves. */
export const PUZZLE_MOVES = [PUZZLE_FEN, ['Rf8+', 'Bg8']].reduce<Record<string, string[]>[]>((all, step) => {
  const chess = new Chess(PUZZLE_FEN)
  if (Array.isArray(step)) step.forEach((san) => chess.move(san))
  const to: Record<string, string[]> = {}
  for (const m of chess.moves({ verbose: true })) (to[m.from] ??= []).push(m.to)
  return [...all, to]
}, [])

/** The opening the Bootcamp's board is on. */
export const ITALIAN = playLine('e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6')
