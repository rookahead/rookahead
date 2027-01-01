import { describe, expect, it } from 'vitest'
import MOVES from '../maia/moves.json'
import { placeOf, shareOf, tokensOf } from '../maia/position'
import { classifyGame, type ReviewedPosition } from './classify'
import { withFound } from './hardToFind'
import { addLine, createTree, mainline, ROOT_ID } from './tree'

describe('a position for Maia', () => {
  it('has a 1 at each piece', () => {
    const tokens = tokensOf('4k3/8/8/8/8/8/8/R3K3 w Q - 0 1')
    expect(tokens.reduce((a, b) => a + b)).toBe(3)
    expect([tokens[3], tokens[4 * 12 + 5], tokens[60 * 12 + 11]]).toEqual([1, 1, 1])
  })
  it('is turned over with Black to move, its moves too', () => {
    expect(tokensOf('r3k3/8/8/8/8/8/8/4K3 b q - 0 1')).toEqual(tokensOf('4k3/8/8/8/8/8/8/R3K3 w Q - 0 1'))
    expect(placeOf('r3k3/8/8/8/8/8/8/4K3 b q - 0 1', 'a8a1')).toBe((MOVES as Record<string, number>).a1a8)
  })
  it('shares everyone out over the legal moves alone', () => {
    const answer = new Float32Array(4352).fill(50)
    const fen = '4k3/8/8/8/8/8/8/R3K3 w Q - 0 1'
    for (const m of ['a1a2', 'a1a3']) answer[placeOf(fen, m)] = 1
    expect(shareOf(answer, fen, 'a1a2', ['a1a2', 'a1a3'])).toBeCloseTo(0.5)
  })
})

describe('how hard a Brilliant move is to find', () => {
  const cp = (value: number) => ({ type: 'cp', value }) as const
  // 1.Rd4 exd4 2.Rb4 cxb4: each time a rook given up for a pawn, where anything else loses.
  const line = mainline(addLine(createTree('r5k1/7r/8/2p1p3/8/8/8/1R1R2K1 w - - 0 1'), ROOT_ID, ['d1d4', 'e5d4', 'b1b4', 'c5b4']).tree)
  const game = (second = -300): Record<string, ReviewedPosition> => ({
    [line[0].fen]: { score: cp(100), bestMove: 'd1d4', pv: ['d1d4', 'e5d4'], second: cp(second) },
    [line[1].fen]: { score: cp(100), bestMove: 'e5d4', pv: ['e5d4'] },
    [line[2].fen]: { score: cp(100), bestMove: 'b1b4', pv: ['b1b4', 'c5b4'], second: cp(-300) },
    [line[3].fen]: { score: cp(100), bestMove: 'c5b4', pv: ['c5b4'] },
    [line[4].fen]: { score: cp(100), bestMove: 'g1g2', pv: ['g1g2'] },
  })
  const evals = game()
  const verdict = (e: typeof evals, move = 1) => classifyGame(line, e).moves[line[move].id].cls

  it('makes it Legendary when fewer than two in a hundred would', async () => {
    const few = await withFound(line, evals, async () => 1.9)
    expect([verdict(few.evals), few.all]).toEqual(['legendary', true])
    expect(verdict((await withFound(line, evals, async () => 2)).evals)).toBe('brilliant')
  })
  it('happens once a game: the rest of the attack is Brilliant', async () => {
    const both = (await withFound(line, evals, async () => 1)).evals
    expect([verdict(both), verdict(both, 3)]).toEqual(['legendary', 'brilliant'])
    const later = (await withFound(line, evals, async (_, uci) => (uci === 'b1b4' ? 1 : 50))).evals
    expect([verdict(later), verdict(later, 3)]).toEqual(['brilliant', 'legendary'])
  })
  it('doesn’t ask about one that another move came close to: it stays Brilliant', async () => {
    const asked: string[] = []
    const close = (await withFound(line, game(80), async (_, uci) => (asked.push(uci), 1))).evals
    expect([verdict(close), asked]).toEqual(['brilliant', ['b1b4']])
  })
  it('leaves it Brilliant when there’s no telling, or not in time', async () => {
    const none = await withFound(line, evals, async () => null)
    expect([verdict(none.evals), none.all]).toEqual(['brilliant', false])
    const late = await withFound(line, evals, () => new Promise(() => {}), 5)
    expect([verdict(late.evals), late.all]).toEqual(['brilliant', false])
  })
  it('asks once for each', async () => {
    let asked = 0
    const first = await withFound(line, evals, async () => (asked++, 3))
    await withFound(line, first.evals, async () => (asked++, 3))
    expect(asked).toBe(2)
  })
})
