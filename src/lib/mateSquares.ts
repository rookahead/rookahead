import type { Chess, Square } from 'chess.js'

/**
 * Why a mated king has nowhere to go: its own square and each one beside it that it would step to if it weren't
 * covered (empty, or holding a piece it could take). Squares its own pieces stand on aren't among them. Null when
 * it isn't mate.
 */
export function mateSquares(chess: Chess): { king: Square; squares: Square[] } | null {
  // A bare board (no kings) while a puzzle loads can't be mate.
  if (!chess.inCheck() || !chess.isCheckmate()) return null
  const side = chess.turn()
  const [king] = chess.findPiece({ type: 'k', color: side })
  const file = king.charCodeAt(0)
  const rank = Number(king[1])
  const squares: Square[] = [king]
  for (let f = file - 1; f <= file + 1; f++)
    for (let r = rank - 1; r <= rank + 1; r++) {
      if (f < 97 || f > 104 || r < 1 || r > 8) continue
      const square = (String.fromCharCode(f) + r) as Square
      if (square !== king && chess.get(square)?.color !== side) squares.push(square)
    }
  return { king, squares }
}
