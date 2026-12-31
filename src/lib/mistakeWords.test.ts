import { describe, expect, it } from 'vitest'
import type { LinePlan } from './mistakeLine'
import { closingLine, hintLine, storyLine, tipLine, wrongLine } from './mistakeWords'

const score = { type: 'cp', value: 300 } as const
const tactic = (moves: string[], wins: string, gain: number, theme = ''): LinePlan => ({ kind: 'tactic', moves, wins, gain, theme, score })
const ids = ['g#1', 'g#17', 'h#8', 'k#22', 'abc#30', 'zz#41', 'q#5', 'w#63', 'lm#12']

describe('closingLine', () => {
  it('says what you won and where it leaves you', () => {
    // A pawn down, the rook takes a loose knight.
    const said = ids.map((id) => closingLine(tactic(['d1d5'], 'a knight', 3), id, '4k3/pp6/8/3n4/8/8/P7/3RK3 w - - 0 1', ['d1d5']))
    for (const s of said) expect(s).toMatch(/a knight/i)
    expect(new Set(said).size).toBeGreaterThan(1)
  })
  it('counts what they take back', () => {
    // The rook takes the queen and the pawn takes the rook.
    expect(closingLine(tactic(['d1d5'], 'the queen', 4), 'g#1', '4k3/8/2p5/3q4/8/8/8/3RK3 w - - 0 1', ['d1d5'])).toMatch(/rook.*queen|queen.*rook/i)
  })
  it('says no more than what is sure when the line had something else in it', () => {
    expect(closingLine(tactic(['d1d5'], 'material', 2), 'g#1', '4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1', ['d1d5'])).toBe('That wins material.')
  })
  it('leaves out what comes after the puzzle, unless it costs you', () => {
    const fen = '4k3/8/8/3n3b/8/8/P7/3RK2R w - - 0 1'
    const free = { ...tactic(['d1d5'], 'a knight', 3), rest: ['e8e7', 'h1h5', 'e7e6'] }
    expect(closingLine(free, 'g#1', fen, ['d1d5'], true)).not.toMatch(/bishop/)
  })
  it('knows a mate that gave something up', () => {
    const plan: LinePlan = { kind: 'mate', moves: [], mateIn: 2, theme: 'Mate in 2', score }
    expect(closingLine(plan, 'g#1', '3r2k1/5ppp/8/8/8/8/3Q1PPP/3R2K1 w - - 0 24', ['d2d8'])).not.toBe('')
    expect(closingLine(plan, 'g#1', 'r5k1/5ppp/8/8/8/8/Q4PPP/R5K1 w - - 0 24', ['a2a8', 'x'])).not.toMatch(/undefined|a king/)
  })
})

describe('the lines before it', () => {
  it('is always the same for one puzzle, and differs between them', () => {
    const plan = tactic(['d1d5'], 'a knight', 3)
    const m = (id: string) => ({ id, fen: '4k3/pp6/8/3n4/8/8/P7/3RK3 w - - 0 1', played: 'e1f1', reply: [], playedScore: score })
    expect(storyLine(plan, m('g#1'))).toBe(storyLine(plan, m('g#1')))
    expect(new Set(ids.map((id) => storyLine(plan, m(id)))).size).toBeGreaterThan(2)
  })
  it('counts on the board', () => {
    const tip = tipLine(tactic(['d1d5'], 'a knight', 3), 'g#1', '4k3/pp6/8/3n4/8/8/P7/3RK3 w - - 0 1')
    expect(tip).toBe('Their knight has no guard. There’s only one thing to take. What comes after it?')
  })
  it('gives the idea with the first hint', () => {
    const plan = tactic(['c3d5', 'a7a6', 'd5c7'], 'a rook', 5, 'Fork')
    const fen = 'r3k3/p7/8/8/8/2N5/8/4K3 w - - 0 1'
    expect(hintLine(plan, fen, 'c3d5', true)).toBe('Your knight has the move. It can hit two things at once.')
    expect(hintLine(plan, fen, 'c3d5', false)).toBe('Your knight has the move.')
  })
  it('says what a wrong try runs into', () => {
    expect(wrongLine(tactic(['a1a2'], 'a rook', 5), 'g#1', '4k3/8/2p5/8/8/8/8/3RK3 w - - 0 1', 'd1d5', 'c6d5')).toBe('They just take your rook. Look again.')
  })
})
