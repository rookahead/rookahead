import { describe, expect, it } from 'vitest'
import { lineGoal, lineSan, mateFor, planFrom, tacticEnd } from './mistakeLine'

const SCHOLAR = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4'
// Nc7+ forks the king on e8 and the rook on a8.
const FORK = 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1'
const FORK_LINE = ['b5c7', 'e8d7', 'c7a8']

describe('mateFor', () => {
  it('reads a mate for the side asked about, White POV', () => {
    expect(mateFor({ type: 'mate', value: 3 }, 'white')).toBe(3)
    expect(mateFor({ type: 'mate', value: -2 }, 'black')).toBe(2)
    expect(mateFor({ type: 'mate', value: -2 }, 'white')).toBeNull()
    expect(mateFor({ type: 'cp', value: 900 }, 'white')).toBeNull()
  })
})

describe('tacticEnd', () => {
  it('ends on the move that wins the piece and keeps it', () => {
    expect(tacticEnd(FORK, 'white', FORK_LINE)).toMatchObject({ end: 2, gain: 5 })
  })

  it('finds nothing when the material comes straight back', () => {
    // Nxe5 wins a pawn and Black takes nothing back, but a pawn isn't a tactic; a trade isn't either.
    expect(tacticEnd('4k3/8/8/4p3/8/5N2/8/4K3 w - - 0 1', 'white', ['f3e5']).end).toBe(-1)
    expect(tacticEnd('4k3/8/3n4/4p3/8/5N2/8/4K3 w - - 0 1', 'white', ['f3e5', 'd6e4']).end).toBe(-1)
  })
})

describe('planFrom', () => {
  it('plays a missed mate out to the mate', () => {
    const plan = planFrom(SCHOLAR, 'white', { score: { type: 'mate', value: 1 }, pv: ['h5f7'] })
    expect(plan).toMatchObject({ kind: 'mate', mateIn: 1, moves: ['h5f7'], theme: 'Mate in 1' })
    expect(lineGoal(plan)).toBe('Mate in 1')
  })

  it('cuts a mate line at your mating move', () => {
    const pv = ['a1a2', 'b1b2', 'a2a3', 'b2b3', 'a3a4', 'b3b4']
    expect(planFrom(SCHOLAR, 'white', { score: { type: 'mate', value: 2 }, pv }).moves).toEqual(pv.slice(0, 3))
  })

  it('plays a tactic out to the piece it wins, and knows its name', () => {
    const plan = planFrom(FORK, 'white', { score: { type: 'cp', value: 600 }, pv: [...FORK_LINE, 'd7c7'] })
    expect(plan).toMatchObject({ kind: 'tactic', moves: FORK_LINE, wins: 'a rook', theme: 'Fork' })
    expect(lineGoal(plan)).toBe('Win a rook')
  })

  it('names a fork the king could have taken', () => {
    const fen = 'rbb1r1k1/pp2Bppp/3P4/4p3/2BnN3/8/Pq3PPP/R2QR1K1 w - - 0 16'
    expect(planFrom(fen, 'white', { score: { type: 'cp', value: 880 }, pv: ['c4f7', 'g8h8', 'f7e8', 'c8f5', 'd6d7', 'b8c7'] })).toMatchObject({ kind: 'tactic', theme: 'Fork', wins: 'a rook' })
  })

  it('takes a free piece in one move', () => {
    const hanging = '4k3/8/8/8/8/8/1r6/RK6 w - - 0 1'
    expect(planFrom(hanging, 'white', { score: { type: 'cp', value: 500 }, pv: ['b1b2', 'e8d7'] })).toMatchObject({ kind: 'tactic', moves: ['b1b2'], wins: 'a rook', theme: 'Free piece' })
  })

  it('makes no puzzle of a quiet move, a mate too long to see, or one against you', () => {
    const cp = { type: 'cp', value: 40 } as const
    expect(planFrom(FORK, 'white', { score: cp, pv: ['e1d2', 'e8d7', 'd2e3', 'd7e6'] }).kind).toBe('none')
    expect(planFrom(SCHOLAR, 'white', { score: { type: 'mate', value: -3 }, pv: ['h5h4'] }).kind).toBe('none')
    expect(planFrom(SCHOLAR, 'white', { score: { type: 'mate', value: 12 }, pv: ['h5h4'] }).kind).toBe('none')
  })
})

describe('lineSan', () => {
  it('numbers a line, starting with Black when it is Black to move', () => {
    expect(lineSan(FORK, FORK_LINE)).toBe('1. Nc7+ Kd7 2. Nxa8')
    expect(lineSan('r3k3/8/8/8/8/8/8/4K3 b - - 0 7', ['e8d7', 'e1d2'])).toBe('7… Kd7 8. Kd2')
  })
})
