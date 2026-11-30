// Setting up a position: what each square holds, and what a position can have (castling, en passant, a move to make).
import { Chess, DEFAULT_POSITION, validateFen, type Square } from 'chess.js'

export const START = DEFAULT_POSITION.split(' ')[0]
export const EMPTY = '8/8/8/8/8/8/8/8'
export type Castle = 'K' | 'Q' | 'k' | 'q'
export const CASTLES: { id: Castle; label: string; title: string; king: string; rook: string; piece: string }[] = [
  { id: 'K', label: 'W O-O', title: 'White O-O', king: 'e1', rook: 'h1', piece: 'K' },
  { id: 'k', label: 'B O-O', title: 'Black O-O', king: 'e8', rook: 'h8', piece: 'k' },
  { id: 'Q', label: 'W O-O-O', title: 'White O-O-O', king: 'e1', rook: 'a1', piece: 'K' },
  { id: 'q', label: 'B O-O-O', title: 'Black O-O-O', king: 'e8', rook: 'a8', piece: 'k' },
]

/** A position as it's set up: `ep` is the square a pawn could be taken on, or "-". */
export interface Setup {
  board: string
  turn: 'w' | 'b'
  castles: Record<Castle, boolean>
  ep: string
}

/** A FEN (or just the start of one) as a setup; null when its board doesn't read as one. */
export function readSetup(fen: string, was?: Setup): Setup | null {
  const [board, turn, castling, ep] = fen.trim().split(/\s+/)
  if (!isBoard(board)) return null
  const can = (c: Castle) => (castling ? castling.includes(c) : (was?.castles[c] ?? false))
  return {
    board,
    turn: turn === 'w' || turn === 'b' ? turn : (was?.turn ?? 'w'),
    castles: { K: can('K'), Q: can('Q'), k: can('k'), q: can('q') },
    ep: ep ?? (castling || turn ? '-' : (was?.ep ?? '-')),
  }
}

/** Eight rows of eight squares. */
function isBoard(board: string): boolean {
  const rows = board.split('/')
  return rows.length === 8 && rows.every((row) => /^[1-8pnbrqkPNBRQK]+$/.test(row) && [...row].reduce((n, c) => n + (/\d/.test(c) ? Number(c) : 1), 0) === 8)
}

/** Its FEN, with only the castling and en passant it can have. */
export function setupFen(s: Setup): string {
  const castling = (['K', 'Q', 'k', 'q'] as const).filter((id) => s.castles[id] && canCastle(s.board, CASTLES.find((c) => c.id === id)!)).join('')
  const start = `${s.board} ${s.turn} ${castling || '-'}`
  return `${start} ${s.ep !== '-' && enPassants(start).includes(s.ep) ? s.ep : '-'} 0 1`
}

/** The squares a pawn could be taken on en passant, for the side to move: only where one really can be. */
export function enPassants(fen: string): string[] {
  const [board, turn, castling = '-'] = fen.split(' ')
  const white = turn !== 'b'
  const at = squares(board)
  const [mine, theirs] = white ? ['P', 'p'] : ['p', 'P']
  // Their pawn's rank, the square it passed over and the one it came from.
  const [rank, over, from] = white ? [5, 6, 7] : [4, 3, 2]
  return [...'abcdefgh'].flatMap((f, i, files) => {
    if (at.get(f + rank) !== theirs || at.has(f + over) || at.has(f + from)) return []
    if (at.get((files[i - 1] ?? '') + rank) !== mine && at.get((files[i + 1] ?? '') + rank) !== mine) return []
    try {
      // Not when taking it would leave the king in check.
      const moves = new Chess(`${board} ${turn} ${castling} ${f}${over} 0 1`).moves({ verbose: true })
      return moves.some((m) => m.flags.includes('e')) ? [f + over] : []
    } catch {
      return []
    }
  })
}

/** The piece on each square of a FEN's board part, as a map. */
function squares(board: string): Map<string, string> {
  const out = new Map<string, string>()
  board.split('/').forEach((row, r) => {
    let f = 0
    for (const ch of row) {
      if (/\d/.test(ch)) f += Number(ch)
      else out.set(`${'abcdefgh'[f++]}${8 - r}`, ch)
    }
  })
  return out
}

/** Castling a side may still have: its king and that rook on their starting squares. */
export function canCastle(board: string, c: (typeof CASTLES)[number]): boolean {
  const at = squares(board)
  return at.get(c.king) === c.piece && at.get(c.rook) === (c.piece === 'K' ? 'R' : 'r')
}

/** What's wrong with a position, in words, or null when it can be played from. */
export function problem(fen: string): string | null {
  const board = fen.split(' ')[0]
  const rows = board.split('/')
  if (/p/i.test(rows[0]) || /p/i.test(rows[7])) return 'Pawns can’t stand on the first or last rank.'
  const ok = validateFen(fen)
  if (!ok.ok) {
    const why = (ok.error ?? '').replace(/^Invalid FEN: /, '')
    if (/missing (white|black) king/.test(why)) return `Each side needs a king (${why.includes('white') ? 'White' : 'Black'} has none).`
    if (/too many/.test(why)) return 'Each side can have only one king.'
    return `That position can’t be played: ${why}.`
  }
  // The side not to move can't be in check: it would be taken next move.
  const chess = new Chess(fen)
  const turn = fen.split(' ')[1] as 'w' | 'b'
  const other = turn === 'w' ? 'b' : 'w'
  const king = [...squares(board)].find(([, p]) => p === (other === 'w' ? 'K' : 'k'))?.[0] as Square | undefined
  if (king && chess.isAttacked(king, turn)) return `${other === 'w' ? 'White' : 'Black'} is in check, but it’s ${turn === 'w' ? 'White' : 'Black'} to move.`
  return null
}
