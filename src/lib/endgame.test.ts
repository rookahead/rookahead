import { describe, expect, it } from 'vitest'
import { endgameGoal, keeps } from './endgame'
import { endgamePlan, lineGoal, planMistake } from './mistakeLine'
import type { Score } from './uci'

const cp = (value: number): Score => ({ type: 'cp', value })
const PAWNS = '8/8/1k3ppp/1P1K4/6P1/7P/8/8 b - - 2 44'

describe('endgameGoal', () => {
  it('knows a draw lost and a win let go', () => {
    expect(endgameGoal(PAWNS, 'black', cp(56), cp(565), cp(597))).toBe('draw')
    expect(endgameGoal('8/8/3K4/8/p2k4/P7/8/8 w - - 0 54', 'white', cp(600), cp(0), cp(0))).toBe('win')
  })

  it('leaves out what was lost or won anyway, a full board, and a king in check', () => {
    expect(endgameGoal(PAWNS, 'black', cp(300), cp(565), cp(597))).toBeNull()
    expect(endgameGoal(PAWNS, 'black', cp(-600), cp(0), cp(-300))).toBeNull()
    expect(endgameGoal('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', 'white', cp(30), cp(-300), cp(-300))).toBeNull()
    expect(endgameGoal('8/8/8/8/k6R/8/8/4K3 b - - 0 1', 'black', cp(0), cp(500), cp(500))).toBeNull()
  })

  it('leaves out a mate you walked into', () => expect(endgameGoal(PAWNS, 'black', cp(0), cp(500), { type: 'mate', value: 1 })).toBeNull())

  it('takes any move that keeps it', () => {
    expect([keeps('draw', cp(60), 'black'), keeps('draw', cp(300), 'black'), keeps('win', cp(300), 'white'), keeps('win', cp(20), 'white')]).toEqual([true, false, true, false])
  })
})

describe('endgamePlan', () => {
  it('says what your move allowed and what the right one does', () => {
    const fen = '8/8/P7/r7/1R6/1K3pk1/8/8 w - - 4 52'
    const plan = endgamePlan(fen, 'white', { score: cp(0), second: cp(-600), pv: ['b4b6', 'f3f2', 'b6g6', 'g3f3', 'g6f6', 'f3e2'] }, 'b4a4', { score: cp(-700), pv: ['a5a4', 'b3a4', 'f3f2', 'a4a5', 'f2f1q'] })
    expect(plan).toMatchObject({ kind: 'endgame', goal: 'draw', moves: ['b4b6'], allowed: 'It lets their pawn through.', why: "Their pawn is stopped, and it's a draw.", theme: 'Hold the draw' })
    expect(lineGoal(plan)).toBe('Hold the draw')
  })

  it("doesn't call a rook safe when the rooks come off", () => {
    const fen = '8/1KP5/2R5/2r5/2k5/1p6/8/8 b - - 2 63'
    const plan = endgamePlan(fen, 'black', { score: cp(0), second: cp(600), pv: ['c5c6', 'b7c6', 'b3b2', 'c7c8q', 'b2b1q'] }, 'b3b2', { score: cp(700), pv: ['c6c5', 'c4d4', 'c5b5'] })
    expect(plan).toMatchObject({ allowed: 'It loses the rook.', why: 'Trade the last pieces. The pawns alone are a draw.' })
  })

  it('sees the kings face to face', () => {
    const fen = '8/8/4k3/8/3KP3/8/8/8 b - - 0 1'
    const plan = endgamePlan(fen, 'black', { score: cp(0), second: cp(500), pv: ['e6d6', 'e4e5', 'd6e6', 'd4e4'] }, 'e6f6', { score: cp(500), pv: ['d4d5', 'f6e7'] })
    expect(plan.why).toBe('The kings stand face to face, and theirs has to step aside.')
  })

  it('makes no puzzle when the engine sees a second way after all', () => {
    expect(endgamePlan(PAWNS, 'black', { score: cp(0), second: cp(20), pv: ['h6h5'] }, 'f6f5', { score: cp(600), pv: [] }).kind).toBe('none')
  })
})

describe('planMistake', () => {
  it('takes a drawn endgame for one, though its line wins pawns on the way', async () => {
    const pv = ['h6h5', 'g4h5', 'g6h5', 'd5e6', 'b6b5', 'e6f6', 'b5c5']
    const m = { id: 'planned-draw', fen: PAWNS, color: 'black' as const, type: 'endgame', played: 'f6f5' }
    const search = async (fen: string) => (fen === PAWNS ? { score: cp(0), second: cp(565), pv, depth: 22 } : { score: cp(600), pv: ['g4f5'], depth: 20 })
    expect(await planMistake(m, search)).toMatchObject({ kind: 'endgame', goal: 'draw', moves: ['h6h5'] })
  })
})
