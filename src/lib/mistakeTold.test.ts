import { describe, expect, it } from 'vitest'
import { tellLine } from './mistakeTold'

describe('tellLine', () => {
  it('tells a mate that starts with a queen given up', () => {
    // Back rank: the queen goes, the rook takes back.
    expect(tellLine('3r2k1/5ppp/8/8/8/8/3Q1PPP/3R2K1 w - - 0 1', ['d2d8', 'e8d8'])).toHaveLength(1)
    expect(tellLine('2r3k1/5ppp/8/8/4Q3/8/5PPP/4R1K1 w - - 0 1', ['e4e8', 'c8e8', 'e1e8'])).toEqual(['You give up the queen, with check. Their rook has to take.', "Your rook takes back, and it's mate. Their own pawns shut the king in."])
  })
  it('tells a fork, then what it wins', () => {
    expect(tellLine('r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', ['b5c7', 'e8d7', 'c7a8'])).toEqual(['Your knight gives check and hits their rook too. The king has to move.', 'Then your knight takes their rook, and nothing guards it.'])
  })
  it('says what a trade came to when the last move only takes back', () => {
    expect(tellLine('4k3/8/2p5/3n4/8/8/8/3RK3 w - - 0 1', ['d1d5', 'c6d5'], 'a knight')).toHaveLength(1)
    expect(tellLine('4k3/8/3b4/4n3/3P4/6B1/8/4K3 w - - 0 1', ['g3e5', 'd6e5', 'd4e5'], 'a knight').at(-1)).toBe('Your pawn takes back. That wins a knight.')
  })
  it('stops at a move that cannot be played, and never says a square', () => {
    const steps = tellLine('r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', ['b5c7', 'a1a1'])
    expect(steps).toHaveLength(1)
    expect(steps.join(' ')).not.toMatch(/\b[a-h][1-8]\b/)
  })
})
