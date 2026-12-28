import { describe, expect, it } from 'vitest'
import { countText, mistakeType } from './mistakeTypes'
import type { Score } from './uci'

const cp = (value: number): Score => ({ type: 'cp', value })
const mate = (value: number): Score => ({ type: 'mate', value })

describe('mistakeType', () => {
  it('knows a missed mate', () => {
    const fen = '3r2k1/ppp2p1p/6p1/8/2qBQ3/2n5/5PPP/4R1K1 w - - 0 29'
    expect(mistakeType({ fen, played: 'e1c1', best: ['e4e8', 'd8e8', 'e1e8'], reply: ['c3e2'], bestScore: mate(2), playedScore: cp(-1280) })).toBe('missedMate')
  })

  it('knows a mate you walked into', () => {
    const fen = '6k1/6p1/7p/2Q5/P2p1q2/3b1P2/6PP/5rRK w - - 1 40'
    expect(mistakeType({ fen, played: 'a4a5', best: ['h2h3', 'f1g1', 'h1g1', 'g8h7'], reply: ['f1g1', 'h1g1', 'f4e3', 'g1h1'], bestScore: cp(-460), playedScore: mate(-3) })).toBe('intoMate')
  })

  it('knows a tactic you missed by what the line wins', () => {
    const fen = 'rbb1r1k1/pp2Bppp/3P4/4p3/2BnN3/8/Pq3PPP/R2QR1K1 w - - 0 16'
    expect(mistakeType({ fen, played: 'd1a4', best: ['c4f7', 'g8h8', 'f7e8', 'c8f5'], reply: ['b7b5'], bestScore: cp(920), playedScore: cp(-20) })).toBe('missedTactic')
  })

  it('knows a tactic that wins later than the saved moves show, by the score', () => {
    const fen = 'r1brq1k1/5p1p/p2bp1p1/1p1n4/N7/1P1B1Q2/PB3PPP/2RR2K1 w - - 0 21'
    const at = { fen, played: 'a4c3', best: ['d3e4', 'b5a4', 'e4d5', 'b2a3'], reply: ['c8b7'], bestScore: cp(350) }
    expect(mistakeType({ ...at, playedScore: cp(30) })).toBe('missedTactic')
    // As good a score after the move too: this move isn't what lost it.
    expect(mistakeType({ ...at, playedScore: cp(200) })).toBe('positional')
  })

  it('knows a piece you gave away', () => {
    const fen = '8/pB2kppp/8/8/1n3P2/1PK1P1P1/7P/8 b - - 4 29'
    expect(mistakeType({ fen, played: 'b4c6', best: ['a7a5', 'e3e4', 'f7f6', 'c3c4'], reply: ['b7c6', 'e7d6', 'c6g2', 'a7a5'], bestScore: cp(240), playedScore: cp(540) })).toBe('gavePiece')
  })

  it("doesn't take a trade for a piece given away, or won", () => {
    const fen = 'r2r2k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1'
    expect(mistakeType({ fen, played: 'd1d8', best: ['g1f1', 'd8d1'], reply: ['a8d8'], bestScore: cp(-500), playedScore: cp(-560) })).toBe('positional')
    const even = '3r2k1/3r1ppp/8/8/8/8/3R1PPP/3R2K1 w - - 0 1'
    expect(mistakeType({ fen: even, played: 'd2d7', best: ['h2h3', 'd7d2', 'd1d2', 'd8d2'], reply: ['d8d7', 'd1d7'], bestScore: cp(0), playedScore: cp(-150) })).toBe('positional')
  })

  it('reads a review that saved only the best move: a capture they can take back wins nothing', () => {
    const even = '3r2k1/3r1ppp/8/8/8/8/3R1PPP/3R2K1 w - - 0 1'
    expect(mistakeType({ fen: even, played: 'h2h3', best: ['d2d7'], reply: ['d7d2'], bestScore: cp(20), playedScore: cp(-130) })).toBe('positional')
    const loose = '6k1/3n1ppp/8/8/8/8/3R1PPP/6K1 w - - 0 1'
    expect(mistakeType({ fen: loose, played: 'h2h3', best: ['d2d7'], reply: ['d7f6'], bestScore: cp(500), playedScore: cp(200) })).toBe('missedTactic')
  })

  it('calls the rest positional', () => {
    const fen = 'r1bqkbnr/ppp2ppp/2n5/3pp3/6P1/1P2P3/P1PP1PBP/RNBQK1NR b KQkq - 0 4'
    expect(mistakeType({ fen, played: 'g8e7', best: ['h7h5', 'g4h5', 'e5e4', 'h2h4'], reply: ['h2h3', 'h7h5'], bestScore: cp(-120), playedScore: cp(60) })).toBe('positional')
  })
})

describe('countText', () => {
  it('writes counts in full, and shortens from ten thousand', () => {
    expect([0, 53, 1284, 9999, 10000, 12840, 310000, 1000000].map(countText)).toEqual(['0', '53', '1,284', '9,999', '10K', '12.8K', '310K', '1M'])
  })
})
