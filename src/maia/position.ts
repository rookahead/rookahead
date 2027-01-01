// A position and its moves as Maia-3 reads them: from White's side, so with Black to move the board is turned over.
import MOVES from './moves.json'

const PLACES: Record<string, number> = MOVES
const PIECES = 'PNBRQKpnbrqk'

const blackToMove = (fen: string) => fen.split(' ')[1] === 'b'
const turned = (square: string) => square[0] + (9 - Number(square[1]))
const swapped = (piece: string) => (piece === piece.toUpperCase() ? piece.toLowerCase() : piece.toUpperCase())

/** The board, a1 to h8: for each square, a 1 at the piece on it. */
export function tokensOf(fen: string): Float32Array {
  const tokens = new Float32Array(64 * 12)
  const black = blackToMove(fen)
  fen
    .split(' ')[0]
    .split('/')
    .forEach((row, i) => {
      let file = 0
      for (const c of row) {
        if (/\d/.test(c)) file += Number(c)
        else {
          const rank = black ? i : 7 - i
          tokens[(rank * 8 + file) * 12 + PIECES.indexOf(black ? swapped(c) : c)] = 1
          file++
        }
      }
    })
  return tokens
}

/** Where a move (UCI) is in the model's answer. */
export const placeOf = (fen: string, uci: string): number => PLACES[blackToMove(fen) ? turned(uci.slice(0, 2)) + turned(uci.slice(2, 4)) + uci.slice(4) : uci]

/** The share of players who'd choose `uci` out of every legal move, 0 to 1, from the model's answer. */
export function shareOf(answer: ArrayLike<number>, fen: string, uci: string, legal: string[]): number {
  const raw = legal.map((m) => answer[placeOf(fen, m)])
  const top = Math.max(...raw)
  const weights = raw.map((v) => Math.exp(v - top))
  return weights[legal.indexOf(uci)] / weights.reduce((a, b) => a + b, 0)
}
