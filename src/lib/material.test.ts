import { describe, expect, it } from 'vitest'
import { materialDiff } from './material'

describe('materialDiff', () => {
  it('is empty at the start', () => {
    expect(materialDiff('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toEqual({ captured: { white: [], black: [] }, advantage: { white: 0, black: 0 } })
  })
  it('cancels like for like and keeps the rest', () => {
    // White has taken a rook and a pawn, Black a pawn and a knight: White is a rook for a knight up.
    const d = materialDiff('1nbqkbnr/ppppppp1/8/8/8/8/PPPPPPP1/R1BQKBNR w Kk - 0 1')
    expect(d.captured).toEqual({ white: ['rook'], black: ['knight'] })
    expect(d.advantage).toEqual({ white: 2, black: 0 })
  })
})
