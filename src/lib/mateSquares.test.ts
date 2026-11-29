import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { mateSquares } from './mateSquares'

const of = (fen: string) => {
  const mate = mateSquares(new Chess(fen, { skipValidation: true }))
  return mate && { king: mate.king, squares: [...mate.squares].sort() }
}

describe('mateSquares', () => {
  it('leaves out the squares its own pieces stand on, and those off the board', () => {
    expect(of('4R1k1/pp3ppp/8/8/8/8/PP3PPP/6K1 b - - 1 1')).toEqual({ king: 'g8', squares: ['f8', 'g8', 'h8'] })
    expect(of('R6k/6pp/8/8/8/8/8/6K1 b - - 1 1')).toEqual({ king: 'h8', squares: ['g8', 'h8'] })
  })

  it('counts a guarded piece it cannot take', () => {
    expect(of('7k/6Q1/5K2/8/8/8/8/8 b - - 1 1')).toEqual({ king: 'h8', squares: ['g7', 'g8', 'h7', 'h8'] })
  })

  it('is null for a check, a stalemate and a bare board', () => {
    expect(of('4R1k1/5p1p/8/8/8/8/8/6K1 b - - 1 1')).toBeNull()
    expect(of('7k/5Q2/6K1/8/8/8/8/8 b - - 1 1')).toBeNull()
    expect(of('8/8/8/8/8/8/8/8 w - - 0 1')).toBeNull()
  })
})
