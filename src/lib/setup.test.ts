import { describe, expect, it } from 'vitest'
import { EMPTY, enPassants, problem, readSetup, setupFen, START } from './setup'

describe('en passant', () => {
  it('is offered where a pawn can be taken', () => {
    expect(enPassants('4k3/8/8/3pP3/8/8/8/4K3 w - -')).toEqual(['d6'])
    expect(enPassants('4k3/8/8/8/3pP3/8/8/4K3 b - -')).toEqual(['e3'])
    expect(enPassants('4k3/8/8/1pPp4/8/8/8/4K3 w - -')).toEqual(['b6', 'd6'])
  })
  it('isn’t for the other side, past a piece, or with no pawn beside it', () => {
    expect(enPassants('4k3/8/8/3pP3/8/8/8/4K3 b - -')).toEqual([])
    expect(enPassants('4k3/3n4/8/3pP3/8/8/8/4K3 w - -')).toEqual([])
    expect(enPassants('4k3/8/8/3p1P2/8/8/8/4K3 w - -')).toEqual([])
    expect(enPassants('4k3/8/8/p6P/8/8/8/4K3 w - -')).toEqual([])
  })
  it('isn’t when taking would leave the king in check', () => {
    expect(enPassants('4k3/8/8/K2pP2r/8/8/8/8 w - -')).toEqual([])
  })
})

describe('a setup', () => {
  it('reads a FEN and writes it back', () => {
    for (const fen of [`${START} w KQkq - 0 1`, '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1']) expect(setupFen(readSetup(fen)!)).toBe(fen)
  })
  it('leaves out castling and en passant it can’t have', () => {
    expect(setupFen(readSetup('4k3/8/8/3p4/4P3/8/8/4K2R w KQkq d6 5 9')!)).toBe('4k3/8/8/3p4/4P3/8/8/4K2R w K - 0 1')
  })
  it('keeps what a board typed alone doesn’t say', () => {
    const was = readSetup(`${START} b Kq - 0 1`)!
    expect(setupFen(readSetup(START, was)!)).toBe(`${START} b Kq - 0 1`)
  })
  it('needs eight rows of eight', () => {
    expect(readSetup('8/8/8')).toBeNull()
    expect(readSetup('9/8/8/8/8/8/8/8 w')).toBeNull()
    expect(readSetup('7/8/8/8/8/8/8/8 w')).toBeNull()
    expect(readSetup('')).toBeNull()
    expect(readSetup(EMPTY)).not.toBeNull()
  })
  it('says what’s wrong with a position', () => {
    expect(problem(`${EMPTY} w - - 0 1`)).toMatch(/needs a king/)
    expect(problem('4k3/8/8/8/8/8/4R3/4K3 w - - 0 1')).toMatch(/Black is in check/)
    expect(problem(`${START} w KQkq - 0 1`)).toBeNull()
  })
})
