import { describe, expect, it } from 'vitest'
import { explainFor } from './coach'
import type { Color } from './evaluation'
import type { ExplainInput } from './explain'
import { inWords } from './explainWords'

const rows = (input: ExplainInput, you: Color | null) => explainFor(input, you)!.rows.map((r) => `${r.label}: ${r.text}`)

/** The opponent's blunder in the player's Evans Gambit: the player is White. */
const theirs = { fenBefore: 'r1b2r2/1pp1qppk/pbnp2np/7N/2BPP3/B4N1P/P4PP1/1R1QR1K1 b - - 11 16', uci: 'a8b8', san: 'Rb8', cls: 'blunder', best: { pv: ['a6a5', 'e4e5', 'c6b4', 'b1b3', 'c8f5', 'e5d6', 'e7d6', 'b3e3', 'd6d7', 'g2g4', 'f5e6', 'e3e6'], score: { type: 'cp', value: 146 } }, reply: { pv: ['e4e5', 'g6h4', 'e5d6', 'h4f3', 'd1f3', 'e7g5', 'd6c7', 'c6d4', 'f3d3', 'c8f5', 'c7b8r', 'f8b8'], score: { type: 'cp', value: 487 } } } as ExplainInput
/** The player's own mistake, as Black. */
const mine = { fenBefore: '2r1r2k/1p1b1p1n/1p4p1/p2nP3/3NB2B/P4P1P/6P1/2R1R1K1 b - - 1 29', uci: 'd5c3', san: 'Nc3', cls: 'blunder', best: { pv: ['c8c1', 'e1c1', 'e8e5', 'h4g3', 'e5h5', 'f3f4', 'h7f6', 'e4f3', 'h5h7', 'd4b3', 'h7g7'], score: { type: 'cp', value: 41 } }, reply: { pv: ['e4b7', 'c8c4', 'h4f2', 'b6b5', 'g1h2', 'e8b8', 'e5e6', 'f7e6', 'b7a6', 'b8b6', 'd4b5', 'b6a6'], score: { type: 'cp', value: 292 } } } as ExplainInput
/** The opponent forked: both rooks. */
const forked = { fenBefore: '2r4k/5p2/4r1p1/4P3/1p6/2n1RPBP/2R3PK/8 w - - 0 39', uci: 'c2b2', san: 'Rb2', cls: 'blunder', best: { pv: ['g3h4', 'h8h7', 'h4f6', 'c8c5', 'e3d3', 'g6g5', 'g2g4', 'c5b5', 'h2g3', 'e6c6', 'd3d7', 'h7g6'], score: { type: 'cp', value: 106 } }, reply: { pv: ['c3d1', 'e3b3', 'd1b2', 'b3b2', 'e6b6', 'b2b3', 'c8c1', 'g3f2', 'b6b5', 'f2h4', 'c1c3', 'b3b2'], score: { type: 'cp', value: -253 } }, previous: 'e8e6' } as ExplainInput

describe('Explain in words', () => {
  it('says "you" to the player, whoever moved', () => {
    expect(rows(theirs, 'white')).toEqual([
      'How it loses: You can push the pawn to e5, which wins their d6 pawn. You’re winning (+4.87).',
      'Better: They could push the pawn to a5, getting ready to bring the knight to b4. You stay better, but they’re still in it (+1.46).',
      'Why it works: You can push the pawn to e5. Their d6 pawn can’t take it, because it’s pinned to the queen. You can win the pawn on d6, and attack their queen too.',
    ])
    expect(rows(theirs, 'black')).toEqual([
      'How it loses: They can push the pawn to e5, which wins your d6 pawn. They’re winning (+4.87).',
      'Better: You could push the pawn to a5, getting ready to bring the knight to b4. They stay better, but you’re still in it (+1.46).',
      'Why it works: They can push the pawn to e5. Your d6 pawn can’t take it, because it’s pinned to the queen. They can win the pawn on d6, and attack your queen too.',
    ])
    expect(rows(mine, 'black')).toEqual([
      'Your move: You open the way for their bishop.',
      'How it loses: They can win your b7 pawn with the bishop. They’re clearly better (+2.92).',
      'Better: You could take their c1 rook with the rook, then win their e5 pawn with the rook. They stay only a little better (+0.41).',
    ])
  })
  it('goes by the sides’ names when watching', () => {
    expect(rows(mine, null)).toEqual([
      'Black’s move: Black opens the way for White’s bishop.',
      'How it loses: White can win Black’s b7 pawn with the bishop. White is clearly better (+2.92).',
      'Better: Black could take White’s c1 rook with the rook, then win White’s e5 pawn with the rook. White stays only a little better (+0.41).',
    ])
  })
  it('counts two of a kind once', () => {
    expect(rows(forked, 'black').join(' ')).toContain('which forks their two rooks')
  })
  it('leaves no moves in notation in the rows, and keeps them in the lines', () => {
    for (const input of [theirs, mine, forked])
      for (const you of ['white', 'black', null] as const) {
        const e = explainFor(input, you)!
        for (const r of e.rows) expect(`${r.label} ${r.text}`).not.toMatch(/\d(\.|…)[A-Za-z]|\b[KQRBN][a-h]?x?[a-h][1-8]|O-O/)
        expect(e.lines[0].text).toMatch(/^\d+(\.|…)/)
      }
  })
  it('says a capture once when it’s the win', () => {
    const input = { fenBefore: '1r3r2/1p1q2pk/pR1pp2p/4n2N/2B5/B6P/P4PP1/3QR1K1 w - - 0 23', uci: 'e1e5', san: 'Rxe5', cls: 'brilliant', best: { pv: ['e1e5'], score: { type: 'cp', value: 1368 } }, reply: { pv: ['d7f7'], score: { type: 'cp', value: 1354 } } } as ExplainInput
    const told = { rows: [{ key: 'take' as const, label: 'If 23…dxe5', text: '24.Qxd7 wins the queen.', shapes: [], play: { fen: input.fenBefore, uci: ['e1e5', 'd6e5', 'd1d7'] } }], lines: [] }
    expect(inWords(told, input, 'white').rows[0]).toMatchObject({ label: 'If they take', text: 'You win their queen with the queen.' })
    expect(inWords(told, input, 'black').rows[0]).toMatchObject({ label: 'If you take', text: 'They win your queen with the queen.' })
  })
  it('says a few moves in a row side by side', () => {
    const input = { fenBefore: mine.fenBefore, uci: mine.uci, san: mine.san, cls: 'best', best: mine.best, reply: mine.reply } as ExplainInput
    const told = { rows: [{ key: 'result' as const, label: 'Then', text: '30.Bxb7 Rc7 31.Ba6 wins the b7 pawn (+1.00).', shapes: [] }], lines: [] }
    expect(inWords(told, input, 'black').rows[0].text).toBe('They take your b7 pawn with the bishop, you bring the rook to c7, they bring the bishop to a6, which wins your b7 pawn (+1.00).')
  })
})
