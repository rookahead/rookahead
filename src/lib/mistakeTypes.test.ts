import { describe, expect, it } from 'vitest'
import { countText, mistakeType } from './mistakeTypes'
import type { Score } from './uci'

const cp = (value: number): Score => ({ type: 'cp', value })
const mate = (value: number): Score => ({ type: 'mate', value })

describe('mistakeType', () => {
  it('keeps a missed mate', () => {
    const fen = '3r2k1/ppp2p1p/6p1/8/2qBQ3/2n5/5PPP/4R1K1 w - - 0 29'
    expect(mistakeType({ fen, played: 'e1c1', best: ['e4e8', 'd8e8', 'e1e8'], reply: ['c3e2'], bestScore: mate(2), playedScore: cp(0) })).toBe('missedMate')
    // Too long to see, or the other side's.
    expect(mistakeType({ fen, played: 'e1c1', best: ['h2h3'], reply: ['c3e2'], bestScore: mate(9), playedScore: cp(0) })).toBeNull()
    expect(mistakeType({ fen, played: 'e1c1', best: ['h2h3'], reply: ['c3e2'], bestScore: mate(-2), playedScore: cp(0) })).toBeNull()
  })

  it('keeps a tactic that wins a piece', () => {
    const fen = 'rbb1r1k1/pp2Bppp/3P4/4p3/2BnN3/8/Pq3PPP/R2QR1K1 w - - 0 16'
    expect(mistakeType({ fen, played: 'd1a4', best: ['c4f7', 'g8h8', 'f7e8', 'c8f5'], reply: ['b7b5'], bestScore: cp(920), playedScore: cp(0) })).toBe('missedTactic')
  })

  it('leaves out one where the move you played won as much', () => {
    const fen = '6k1/3n1ppp/8/8/8/8/1r1R1PPP/6K1 w - - 0 1'
    expect(mistakeType({ fen, played: 'd2b2', best: ['d2d7'], reply: ['d7f6'], bestScore: cp(500), playedScore: cp(0) })).toBeNull()
  })

  it('leaves out a better move whose point the board never shows', () => {
    // The score says it wins, the moves don't.
    const quiet = 'r1brq1k1/5p1p/p2bp1p1/1p1n4/N7/1P1B1Q2/PB3PPP/2RR2K1 w - - 0 21'
    expect(mistakeType({ fen: quiet, played: 'a4c3', best: ['d3e4', 'b5a4', 'e4d5', 'b2a3'], reply: ['c8b7'], bestScore: cp(350), playedScore: cp(0) })).toBeNull()
    const opening = 'r1bqkbnr/ppp2ppp/2n5/3pp3/6P1/1P2P3/P1PP1PBP/RNBQK1NR b KQkq - 0 4'
    expect(mistakeType({ fen: opening, played: 'g8e7', best: ['h7h5', 'g4h5', 'e5e4', 'h2h4'], reply: ['h2h3', 'h7h5'], bestScore: cp(-120), playedScore: cp(0) })).toBeNull()
  })

  it('leaves out a piece you gave away, or a mate you walked into: any safe move was the answer', () => {
    const gave = '8/pB2kppp/8/8/1n3P2/1PK1P1P1/7P/8 b - - 4 29'
    expect(mistakeType({ fen: gave, played: 'b4c6', best: ['a7a5', 'e3e4', 'f7f6', 'c3c4'], reply: ['b7c6', 'e7d6', 'c6g2', 'a7a5'], bestScore: cp(240), playedScore: cp(540) })).toBeNull()
    const into = '6k1/6p1/7p/2Q5/P2p1q2/3b1P2/6PP/5rRK w - - 1 40'
    expect(mistakeType({ fen: into, played: 'a4a5', best: ['h2h3', 'f1g1', 'h1g1', 'g8h7'], reply: ['f1g1', 'h1g1', 'f4e3', 'g1h1'], bestScore: cp(-460), playedScore: mate(-3) })).toBeNull()
  })

  it('reads a review that saved only the best move: a capture they can take back wins nothing', () => {
    const even = '3r2k1/3r1ppp/8/8/8/8/3R1PPP/3R2K1 w - - 0 1'
    expect(mistakeType({ fen: even, played: 'h2h3', best: ['d2d7'], reply: ['d7d2'], bestScore: cp(20), playedScore: cp(0) })).toBeNull()
    const loose = '6k1/3n1ppp/8/8/8/8/3R1PPP/6K1 w - - 0 1'
    expect(mistakeType({ fen: loose, played: 'h2h3', best: ['d2d7'], reply: ['d7f6'], bestScore: cp(500), playedScore: cp(0) })).toBe('missedTactic')
  })
})

describe('longer ones', () => {
  it('keeps a long mate only when it is clear', () => {
    const bare = '8/8/8/4k3/8/8/8/R3K3 w - - 0 1'
    const at = { played: 'a1a2', best: ['e1e2'], reply: ['e5e4'], bestScore: mate(14), playedScore: mate(15) }
    expect(mistakeType({ ...at, fen: bare })).toBe('missedMate')
    expect(mistakeType({ ...at, fen: '8/8/8/4k3/8/7b/8/R3K3 w - - 0 1' })).toBeNull()
  })

  it('reads a tactic that wins at the third move, when the review kept the line', () => {
    const fen = 'r3k3/8/8/8/2N5/8/6P1/4K3 w - - 0 1'
    const best = ['c4b6', 'e8f7', 'g2g3', 'f7g6', 'b6a8', 'g6f5', 'e1e2', 'f5e4']
    const at = { fen, played: 'g2g4', reply: ['a8a1'], bestScore: cp(500), playedScore: cp(-300) }
    expect(mistakeType({ ...at, best })).toBe('missedTactic')
    expect(mistakeType({ ...at, best: best.slice(0, 4) })).toBeNull()
  })

  it('keeps an endgame where one move held', () => {
    const fen = '8/8/1k3ppp/1P1K4/6P1/7P/8/8 b - - 2 44'
    const at = { fen, played: 'f6f5', best: ['h6h5', 'g4h5', 'g6h5', 'd5e6'], reply: ['g4f5', 'g6f5'], bestScore: cp(56), playedScore: cp(597) }
    expect(mistakeType({ ...at, second: cp(565) })).toBe('endgame')
    // Two ways to hold it, or a review from before the second best was kept.
    expect(mistakeType({ ...at, second: cp(40) })).toBeNull()
    expect(mistakeType(at)).toBeNull()
  })
})

describe('countText', () => {
  it('writes counts in full, and shortens from ten thousand', () => {
    expect([0, 53, 1284, 9999, 10000, 12840, 310000, 1000000].map(countText)).toEqual(['0', '53', '1,284', '9,999', '10K', '12.8K', '310K', '1M'])
  })
})
