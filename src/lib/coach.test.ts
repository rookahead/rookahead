import { describe, expect, it } from 'vitest'
import { coachLine as line, coachMood, explainFor, gameQuip, splitQuip } from './coach'
import { NOTATION } from './spoken'
import type { ExplainInput } from './explain'
import book from '../data/openings.json'
import { OPENING_IDEAS } from '../data/openingIdeas'

// Every line here is from one real game (MelonLord-009 – DarkBiishopOnFire, 2026), seen as White.
/** Every line checked here is also checked for length, and for moves and squares: the coach is short, and never says them. */
const coachLine: typeof line = (...a) => {
  const text = line(...a)
  expect(text ?? '').not.toMatch(NOTATION)
  expect((text ?? '').length).toBeLessThan(140)
  return text
}

describe('the coach line', () => {
  it('6.Nxf3: joins a recapture to what else it does, with praise', () => {
    expect(coachLine({ fenBefore: 'rnbqkb1r/pp2pppp/2p2n2/8/2BP4/2N2p2/PPP3PP/R1BQK1NR w KQkq - 0 6', uci: 'g1f3', san: 'Nxf3', cls: 'best', best: { pv: ['g1f3', 'c8f5', 'f3e5', 'e7e6', 'g2g4', 'f6d7', 'g4f5', 'd8h4', 'e1f1', 'h4h3'], score: { type: 'cp', value: -51 }}, reply: { pv: ['c8f5', 'f3e5', 'e7e6', 'g2g4', 'f6d7', 'g4f5', 'd8h4', 'e1f1', 'd7e5', 'c4e2'], score: { type: 'cp', value: -63 }}, previous: 'e4f3' } as ExplainInput, 'white')).toBe('You take back the pawn. Fair is fair.')
  })
  it('8.Ne5+: praises your fork', () => {
    expect(coachLine({ fenBefore: 'rn1q1b1r/pp2pkpp/2p2n2/8/3P2b1/2N2N2/PPP3PP/R1BQK2R w KQ - 0 8', uci: 'f3e5', san: 'Ne5+', cls: 'great', best: { pv: ['f3e5', 'f7g8', 'e5g4', 'b8d7', 'd1e2', 'h7h6', 'c1f4', 'f6g4', 'e2g4', 'd7f6'], score: { type: 'cp', value: 148 }}, reply: { pv: ['f7g8', 'e5g4', 'b8d7', 'd1e2', 'h7h6', 'c1f4', 'f6g4', 'e2g4', 'd7f6', 'g4e6'], score: { type: 'cp', value: 182 }}, previous: 'e8f7' } as ExplainInput, 'white')).toBe('Clutch! You fork their king and bishop.')
  })
  it('8…Kg8: tells the opponent’s move as theirs', () => {
    expect(coachLine({ fenBefore: 'rn1q1b1r/pp2pkpp/2p2n2/4N3/3P2b1/2N5/PPP3PP/R1BQK2R b KQ - 1 8', uci: 'f7g8', san: 'Kg8', cls: 'best', best: { pv: ['f7g8', 'e5g4', 'b8d7', 'd1e2', 'h7h6', 'c1f4', 'f6g4', 'e2g4', 'd7f6', 'g4e6'], score: { type: 'cp', value: 182 }}, reply: { pv: ['e5g4', 'b8d7', 'd1e2', 'h7h6', 'c1f4', 'f6g4', 'e2g4', 'd7f6', 'g4e6', 'g8h7'], score: { type: 'cp', value: 177 }}, previous: 'f3e5' } as ExplainInput, 'white')).toBe('Your opponent gets out of check, but still loses a bishop. Nice!')
  })
  it('11.dxe5: still winning after it, so not a missed winning shot: what was missed, and what the move did', () => {
    expect(coachLine({ fenBefore: 'r2q1bkr/pp1n2pp/2p2n2/4p3/3P2N1/2N5/PPP1Q1PP/R1B1K2R w KQ - 0 11', uci: 'd4e5', san: 'dxe5', cls: 'mistake', best: { pv: ['e2c4', 'f6d5', 'c3d5', 'f8d6', 'd5c7', 'g8f8', 'c7e6', 'f8e7', 'c1g5', 'd7f6'], score: { type: 'cp', value: 1261 }}, reply: { pv: ['h7h5', 'g4f6', 'g7f6', 'c1f4', 'd7e5', 'f4e5', 'f6e5', 'e1g1', 'h8h6', 'g1h1'], score: { type: 'cp', value: 344 }}, previous: 'e7e5' } as ExplainInput, 'white')).toBe('You missed a chance to win a knight. Next time!')
  })
  it('12.Qxg4: a missed mate', () => {
    expect(coachLine({ fenBefore: 'r2q1bkr/pp1n2pp/2p5/4P3/6n1/2N5/PPP1Q1PP/R1B1K2R w KQ - 0 12', uci: 'e2g4', san: 'Qxg4', cls: 'blunder', best: { pv: ['e2c4'], score: { type: 'mate', value: 1 }}, reply: { pv: ['d8e7', 'g4c4', 'e7f7', 'c4f7', 'g8f7', 'c1f4', 'f8e7', 'h1f1', 'h8d8', 'c3e2'], score: { type: 'cp', value: 128 }}, previous: 'f6g4' } as ExplainInput, 'white')).toBe('You had checkmate! So close!')
  })
  it('16…Qb6: the opponent’s mistake, and their better move', () => {
    expect(coachLine({ fenBefore: 'r4bkr/pp4p1/2p4p/2q1n3/Q3N3/8/PPP3PP/R1B2R1K b - - 1 16', uci: 'c5b6', san: 'Qb6', cls: 'mistake', best: { pv: ['c5c4', 'a4c4', 'e5c4', 'c1f4', 'g8h7', 'b2b3', 'c4b6', 'a1e1', 'b6d5', 'f4d6'], score: { type: 'cp', value: 21 }}, reply: { pv: ['c1f4', 'e5g6', 'a4c4', 'g8h7', 'f4g5', 'b6b5', 'c4f7', 'h6g5', 'a2a4', 'b5b2'], score: { type: 'cp', value: 243 }}, previous: 'c3e4' } as ExplainInput, 'white')).toBe('Your opponent made a mistake. Their better option was to bring the queen forward.')
  })
  it('22.b3: a winning shot missed for a pawn', () => {
    expect(coachLine({ fenBefore: '3r1br1/pp4pk/1qp4p/8/4NQ2/8/PPP3PP/R4R1K w - - 1 22', uci: 'b2b3', san: 'b3', cls: 'blunder', best: { pv: ['f4f5', 'g7g6', 'e4f6', 'h7h8', 'f5h3', 'f8g7', 'f6g8', 'h8g8', 'a1b1', 'd8d2'], score: { type: 'cp', value: 416 }}, reply: { pv: ['f8e7', 'f4e5', 'g8e8', 'f1f7', 'b6d4', 'f7g7', 'h7h8', 'g7g5', 'd4e5', 'g5e5'], score: { type: 'cp', value: -8 }}, previous: 'h8g8' } as ExplainInput, 'white')).toBe('You had a winning shot! Your better option was to bring the queen forward with check.')
  })
  it('23.Qf5+: a check that leads nowhere, and your better option', () => {
    expect(coachLine({ fenBefore: '5br1/pp4pk/1qp4p/8/3rNQ2/1P6/P1P3PP/R4R1K w - - 1 23', uci: 'f4f5', san: 'Qf5+', cls: 'blunder', best: { pv: ['c2c3', 'd4d5', 'c3c4', 'd5a5', 'c4c5', 'b6d8', 'a1d1', 'd8e8', 'f4c7', 'e8e4'], score: { type: 'cp', value: 474 }}, reply: { pv: ['h7h8', 'c2c3', 'd4d5', 'f5f7', 'd5e5', 'e4d2', 'e5e7', 'f7g6', 'b6e3', 'd2f3'], score: { type: 'cp', value: 11 }}, previous: 'd8d4' } as ExplainInput, 'white')).toBe('You had a winning shot! Your better option was to push the pawn, which kicks their rook.')
  })
  it('23…Kh8: never says “your opponent” twice', () => {
    expect(coachLine({ fenBefore: '5br1/pp4pk/1qp4p/5Q2/3rN3/1P6/P1P3PP/R4R1K b - - 2 23', uci: 'h7h8', san: 'Kh8', cls: 'great', best: { pv: ['h7h8', 'c2c3', 'd4d5', 'f5f7', 'd5e5', 'e4d2', 'e5e7', 'f7g6', 'b6e3', 'd2f3'], score: { type: 'cp', value: 11 }}, reply: { pv: ['c2c3', 'd4d5', 'f5f7', 'd5e5', 'e4d2', 'e5e7', 'f7g6', 'b6e3', 'd2f3', 'e7e6'], score: { type: 'cp', value: 13 }}, previous: 'f4f5' } as ExplainInput, 'white')).toBe('Your opponent found the only move. They get out of check.')
  })
  it('26.Nf6: a mating sacrifice', () => {
    expect(coachLine({ fenBefore: '6rk/pp4p1/1qp3Qp/2br4/4N3/1PP5/P5PP/R4R1K w - - 3 26', uci: 'e4f6', san: 'Nf6', cls: 'brilliant', best: { pv: ['e4f6', 'd5d1', 'g6h7'], score: { type: 'mate', value: 2 }}, reply: { pv: ['d5g5', 'g6h7'], score: { type: 'mate', value: 1 }}, previous: 'f8c5' } as ExplainInput, 'white')).toBe('You sacrifice the knight. Take it or not, it’s mate! Brilliant!!')
  })
  it('27.Qxh6#: the finish', () => {
    expect(coachLine({ fenBefore: '6rk/pp6/1qp2pQp/2br4/8/1PP5/P5PP/R4R1K w - - 0 27', uci: 'g6h6', san: 'Qxh6#', cls: 'best', best: { pv: ['g6h6'], score: { type: 'mate', value: 1 }}, reply: { pv: [], score: { type: 'mate', value: 0 }}, previous: 'g7f6' } as ExplainInput, 'white')).toBe('Checkmate! Well played.')
  })
})

// More games: the same player's on Chess.com (November 2026), and a strong player's on Lichess, each seen from one side.
describe('the coach line, across games', () => {
  it('19.Qxd8: a trade, then the piece it wins', () => {
    expect(coachLine({ fenBefore: 'r2q1rk1/p5pp/2p5/n3b3/4b3/8/PPP2PPP/R1BQRBK1 w - - 0 19', uci: 'd1d8', san: 'Qxd8', cls: 'great', best: { pv: ['d1d8', 'a8d8', 'e1e4', 'f8e8', 'f1d3', 'c6c5', 'c1g5', 'd8d4', 'e4e1', 'd4b4'], score: { type: 'cp', value: 455 }}, reply: { pv: ['a8d8', 'e1e4', 'f8e8', 'f1d3', 'c6c5', 'c1g5', 'd8d4', 'a1e1', 'd4e4', 'd3e4'], score: { type: 'cp', value: 481 }}, previous: 'd5e4' } as ExplainInput, 'white')).toBe('The only move, and you found it. You trade queens, then your rook wins a bishop.')
  })
  it('2.Nf3: what the opponent missed, said as theirs', () => {
    expect(coachLine({ fenBefore: 'rnbqkbnr/pppp1ppp/8/4p3/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 2', uci: 'g1f3', san: 'Nf3', cls: 'mistake', best: { pv: ['d4e5', 'b8c6', 'g1f3', 'd7d5', 'c1f4', 'g8e7', 'h2h3', 'e7g6', 'e2e3', 'f8c5'], score: { type: 'cp', value: 121 }}, reply: { pv: ['e5e4', 'f3d2', 'g8f6', 'c2c4', 'c7c6', 'b1c3', 'd7d5', 'c4d5', 'c6d5', 'd2b3'], score: { type: 'cp', value: -26 }}} as ExplainInput, 'black')).toBe('Your opponent missed a chance to win a pawn. Don’t tell them!')
  })
  it('22.Ngf3: their king and rook, not “your”', () => {
    expect(coachLine({ fenBefore: 'r3rbk1/1pp2ppp/p7/7b/5Q1P/PPBq4/3N2P1/R1K3NR w - - 1 22', uci: 'g1f3', san: 'Ngf3', cls: 'blunder', best: { pv: ['h1h3', 'd3d7', 'c1b2', 'b7b5', 'h3e3', 'e8e3', 'f4e3', 'c7c5', 'g1f3', 'a8e8'], score: { type: 'cp', value: -9 }}, reply: { pv: ['d3c3', 'c1d1', 'c3a1', 'd1c2', 'h5g6', 'd2e4', 'a1h1', 'f3e5', 'h1g2', 'c2c3'], score: { type: 'cp', value: -2335 }}} as ExplainInput, 'black')).toBe('Blunder by your opponent, you can win a rook and a bishop. How kind!')
  })
  it('49.g4: still winning after it: no “winning shot”', () => {
    expect(coachLine({ fenBefore: '8/p2n4/3k2pp/PPpB4/2P1KP2/8/6PP/8 w - - 0 49', uci: 'g2g4', san: 'g4', cls: 'inaccuracy', best: { pv: ['e4f3', 'd7f6', 'd5f7', 'g6g5', 'f7g6', 'd6c7', 'h2h3', 'c7d6'], score: { type: 'cp', value: 483 }}, reply: { pv: ['d7f6', 'e4f3', 'f6d5', 'c4d5', 'd6d5', 'f3e3', 'c5c4', 'f4f5', 'g6f5', 'g4f5'], score: { type: 'cp', value: 372 }}} as ExplainInput, 'white')).toBe('Not quite. Your better option was to move the king, which steps the king out of the firing line.')
  })
  it('18.Ng5: no praise in a lost position, and no score', () => {
    expect(coachLine({ fenBefore: 'r2q1rk1/bpp3pp/p1n5/4pp2/2P1N3/PB1n1P2/2Q2P1P/R4RK1 w - - 0 18', uci: 'e4g5', san: 'Ng5', cls: 'excellent', best: { pv: ['e4g3', 'd3c5', 'a1d1', 'd8e7', 'g3f5', 'e7f6', 'f5g3', 'g8h8', 'g3e4', 'f6e7'], score: { type: 'cp', value: -901 }}, reply: { pv: ['d8g5', 'g1h1', 'd3c5', 'f1g1', 'g5h4', 'b3a2', 'c6d4', 'c2c3', 'h4e7', 'a1d1'], score: { type: 'cp', value: -1175 }}} as ExplainInput, 'white')).toBe('You give up the knight.')
  })
  it('18.Nd2: a mate threat stopped, found without a search', () => {
    expect(coachLine({ fenBefore: 'r2q1bk1/1pp2ppp/p7/8/2p1rpb1/PP6/1B3QPP/RNK3NR w - - 0 18', uci: 'b1d2', san: 'Nd2', cls: 'excellent', best: { pv: ['g1f3', 'c4b3', 'b1d2', 'e4e8', 'd2b3', 'd8d5', 'b3d4', 'c7c5', 'd4c2', 'a8d8'], score: { type: 'cp', value: -610 }}, reply: { pv: ['c4b3', 'g1f3', 'e4e3', 'd2c4', 'e3e7', 'c4e5', 'g4f5', 'g2g4'], score: { type: 'cp', value: -611 }}, previous: 'd5c4' } as ExplainInput, 'black')).toBe('Your opponent stops the checkmate. Party pooper!')
  })
  it('6…Qh4+: a mate it starts', () => {
    expect(coachLine({ fenBefore: 'rnbqk1nr/pp3ppp/2pb4/3p4/3PP3/2N5/PPPNP1PP/R1BQKB1R b KQkq - 0 6', uci: 'd8h4', san: 'Qh4+', cls: 'great', best: { pv: ['d8h4', 'g2g3', 'd6g3', 'h2g3', 'h4g3'], score: { type: 'mate', value: -3 }}, reply: { pv: ['g2g3', 'd6g3', 'h2g3', 'h4g3'], score: { type: 'mate', value: -2 }}, previous: 'f3e4' } as ExplainInput, 'black')).toBe('Clutch! You have mate in 3.')
  })
  it('24.Rc2: a winning shot missed, and what the move did', () => {
    expect(coachLine({ fenBefore: '2r2rk1/3pb3/p3pnpp/1p6/8/1P6/PR1Q1PPP/4R1K1 w - - 5 24', uci: 'b2c2', san: 'Rc2', cls: 'blunder', best: { pv: ['d2h6', 'g8f7', 'a2a4', 'e7b4', 'e1f1', 'f8h8', 'h6f4', 'f7g7', 'h2h3'], score: { type: 'cp', value: 456 }}, reply: { pv: ['e7b4', 'd2b4', 'c8c2', 'a2a4', 'b5a4', 'b3a4', 'g8f7', 'h2h4', 'f8c8', 'b4f4'], score: { type: 'cp', value: 80 }}} as ExplainInput, 'white')).toBe('You had a winning shot! You could win a pawn.')
  })
  it('12…fxg6: a better move that only takes back isn’t a win', () => {
    expect(coachLine({ fenBefore: 'r1b2rk1/pppp1ppp/2n3B1/q3P3/1b6/1RN1PN2/P1PB1PPP/3Q1RK1 b - - 0 12', uci: 'f7g6', san: 'fxg6', cls: 'inaccuracy', best: { pv: ['h7g6', 'a2a3', 'b4c3', 'd2c3', 'a5c5', 'c3a1', 'c5e7', 'h2h4', 'd7d6', 'e5d6'], score: { type: 'cp', value: 47 }}, reply: { pv: ['a2a3', 'b4c3', 'd2c3', 'a5c5', 'c3b4', 'c6b4', 'a3b4', 'c5e7', 'd1d5', 'f8f7'], score: { type: 'cp', value: 140 }}, previous: 'd3g6' } as ExplainInput, 'black')).toBe('A small slip. Your better option was to take back the bishop with the other pawn.')
  })
  it('11.Qg4: names the queen that’s lost, not what it’s worth in points, and doesn’t call it small', () => {
    const line = (you: 'white' | 'black') =>
      coachLine({ fenBefore: 'r1bq1rk1/p1p1npbp/2p3p1/3p4/3PPP2/P1N4P/1PP3P1/R1BQK2R w KQ - 0 11', uci: 'd1g4', san: 'Qg4', cls: 'inaccuracy', best: { pv: ['e4e5', 'c6c5', 'e1g1', 'c5d4', 'd1d4'], score: { type: 'cp', value: -588 }}, reply: { pv: ['c8g4', 'h3g4', 'c6c5', 'c1d2', 'c5d4', 'e1c1', 'd4c3', 'd2c3'], score: { type: 'cp', value: -891 }}, previous: 'd7d5' } as ExplainInput, you)
    expect(line('black')).toBe('A slip by your opponent, you can win the queen for a bishop.')
    expect(line('white')).toBe('You are about to lose the queen for a bishop. Hmm.')
  })
  it('21…Rxf3: an exchange sacrifice says what it takes', () => {
    expect(coachLine({ fenBefore: '1rb2rk1/2p1q1bp/np1p2p1/1B1Pp2n/1PP1N3/3QBN1P/5PP1/1R2R1K1 b - - 0 21', uci: 'f8f3', san: 'Rxf3', cls: 'excellent', best: { pv: ['h7h6', 'c4c5', 'f8f3', 'g2f3', 'e7h4', 'c5d6', 'c7d6', 'b5a6', 'c8h3', 'b1b3'], score: { type: 'cp', value: 256 }}, reply: { pv: ['g2f3', 'e7h4', 'd3f1', 'h7h6', 'f1g2', 'c8h3', 'g2h2', 'b8f8', 'b5a6', 'f8f3'], score: { type: 'cp', value: 252 }}, previous: 'c3e4' } as ExplainInput, 'black')).toBe('You sacrifice the rook, and it works. Spicy!')
  })
})

describe('the coach line on book moves', () => {
  const cp = (value: number) => ({ type: 'cp' as const, value })
  it('names the opening a book move reaches, instead of calling it a classic', () => {
    const c6: ExplainInput = { fenBefore: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', uci: 'c7c6', san: 'c6', cls: 'book', best: { pv: ['e7e5', 'g1f3'], score: cp(30) }, reply: { pv: ['d2d4', 'd7d5'], score: cp(35) } }
    expect(coachLine(c6, 'white', 'Caro-Kann Defense')).toBe('This is the Caro-Kann Defense. Black gets ready to hit the centre with the next pawn, and the bishop can still get out.')
  })
  it('says what the move does, and nothing filler, when no named line is reached', () => {
    const d4: ExplainInput = { fenBefore: 'rnbqkbnr/pp1ppppp/2p5/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', uci: 'd2d4', san: 'd4', cls: 'book', best: { pv: ['d2d4', 'd7d5'], score: cp(35) }, reply: { pv: ['d7d5', 'b1c3'], score: cp(35) } }
    expect(coachLine(d4, 'white')).toBe('You open a line for your bishop. Fresh air!')
  })
  it('calls the first move a classic, and only the first', () => {
    const e4: ExplainInput = { fenBefore: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', uci: 'e2e4', san: 'e4', cls: 'book', best: { pv: ['e2e4', 'e7e5'], score: cp(30) }, reply: { pv: ['e7e5', 'g1f3'], score: cp(30) } }
    expect(coachLine(e4, 'white')).toBe('A classic first move, straight for the centre.')
    expect(coachLine(e4, 'black')).toBe('Your opponent opens with a classic, straight for the centre.')
  })
})

describe('the coach’s face', () => {
  it('is proud of your best moments, winces at your mistakes, and thinks over a missed chance', () => {
    expect(coachMood('brilliant', true)).toBe('proud')
    expect(coachMood('great', true)).toBe('proud')
    expect(coachMood('best', true)).toBe('pleased')
    expect(coachMood('book', true)).toBe('pleased')
    expect(coachMood('blunder', true)).toBe('ouch')
    expect(coachMood('mistake', true)).toBe('ouch')
    expect(coachMood('miss', true)).toBe('thinking')
    expect(coachMood('inaccuracy', true)).toBe('thinking')
    expect(coachMood('forced', true)).toBe('neutral')
  })
  it('goes wide-eyed at the opponent’s blunder, and stays calm through their ordinary moves', () => {
    expect(coachMood('blunder', false)).toBe('shocked')
    expect(coachMood('miss', false)).toBe('shocked')
    expect(coachMood('inaccuracy', false)).toBe('pleased')
    expect(coachMood('best', false)).toBe('neutral')
    expect(coachMood('excellent', false)).toBe('neutral')
  })
  it('meets a checkmate as the player’s win or loss', () => {
    expect(coachMood('best', true, true)).toBe('proud')
    expect(coachMood('best', false, true)).toBe('ouch')
  })
})

describe('the coach’s word on the game', () => {
  it('cheers a win, by how it ended', () => {
    expect(gameQuip('1-0', 'MelonLord-009 won by checkmate', 'white')).toEqual({ line: 'Checkmate, and a pretty one. Nice job!', mood: 'proud' })
    expect(gameQuip('0-1', 'MelonLord-009 won by resignation', 'black').line).toBe('They resigned. Well played!')
    expect(gameQuip('1-0', 'MelonLord-009 won on time', 'white').line).toBe('You won on time. A win’s a win!')
  })
  it('winces at a loss, and thinks over a draw', () => {
    expect(gameQuip('1-0', 'X won by checkmate', 'black')).toEqual({ line: 'Checkmated, ouch. Let’s see where it went wrong.', mood: 'ouch' })
    expect(gameQuip('0-1', 'X won by resignation', 'white').mood).toBe('ouch')
    expect(gameQuip('1/2-1/2', 'Game drawn by agreement', 'white').mood).toBe('thinking')
    expect(gameQuip(undefined, undefined, 'white').mood).toBe('neutral')
  })
  it('adds the player’s brilliant move', () => {
    expect(gameQuip('1-0', 'MelonLord-009 won by checkmate', 'white', { san: 'Bxf7+', cls: 'brilliant' }).line).toBe('Checkmate, and a pretty one. Nice job! And Bxf7+ was brilliant!')
    expect(gameQuip('1-0', 'MelonLord-009 won by checkmate', 'white', { san: 'Bxf7+', cls: 'legendary' }).line).toMatch(/And Bxf7\+ was legendary!$/)
  })
  it('splits into a bold first sentence and the rest', () => {
    expect(splitQuip('They resigned. Well played!')).toEqual({ title: 'They resigned', rest: 'Well played!' })
    expect(splitQuip('White wins. Let’s see how. And Nxb5 was brilliant!')).toEqual({ title: 'White wins', rest: 'Let’s see how. And Nxb5 was brilliant!' })
    expect(splitQuip('Let’s go through the game.')).toEqual({ title: 'Let’s go through the game', rest: '' })
  })
})

describe('the coach line for a game the player watched', () => {
  it('names the sides instead of “you” and “your opponent”', () => {
    expect(coachLine({ fenBefore: 'r4bkr/pp4p1/2p4p/2q1n3/Q3N3/8/PPP3PP/R1B2R1K b - - 1 16', uci: 'c5b6', san: 'Qb6', cls: 'mistake', best: { pv: ['c5c4', 'a4c4', 'e5c4', 'c1f4', 'g8h7', 'b2b3', 'c4b6', 'a1e1', 'b6d5', 'f4d6'], score: { type: 'cp', value: 21 }}, reply: { pv: ['c1f4', 'e5g6', 'a4c4', 'g8h7', 'f4g5', 'b6b5', 'c4f7', 'h6g5', 'a2a4', 'b5b2'], score: { type: 'cp', value: 243 }}, previous: 'c3e4' } as ExplainInput, null)).toBe(
      'Black makes a mistake. Black’s better option was to bring the queen forward.',
    )
    expect(coachLine({ fenBefore: 'rn1q1b1r/pp2pkpp/2p2n2/8/3P2b1/2N2N2/PPP3PP/R1BQK2R w KQ - 0 8', uci: 'f3e5', san: 'Ne5+', cls: 'great', best: { pv: ['f3e5', 'f7g8', 'e5g4', 'b8d7', 'd1e2', 'h7h6', 'c1f4', 'f6g4', 'e2g4', 'd7f6'], score: { type: 'cp', value: 148 }}, reply: { pv: ['f7g8', 'e5g4', 'b8d7', 'd1e2', 'h7h6', 'c1f4', 'f6g4', 'e2g4', 'd7f6', 'g4e6'], score: { type: 'cp', value: 182 }}, previous: 'e8f7' } as ExplainInput, null)).toBe('White finds the only move. They fork Black’s king and bishop.')
  })
  it('keeps a straight face, and calls the result by the winner', () => {
    expect(coachMood('blunder', null)).toBe('shocked')
    expect(coachMood('best', null)).toBe('neutral')
    expect(gameQuip('1-0', 'Morphy won by checkmate', null)).toEqual({ line: 'White wins by checkmate. Let’s see how.', mood: 'pleased' })
    expect(gameQuip('0-1', 'X won by resignation', null).line).toBe('White resigned. Let’s see why.')
  })
})

describe('what a player said about their own moves', () => {
  it('says what an opening is for', () => {
    expect(coachLine({ fenBefore: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', uci: 'b2b4', san: 'b4', cls: 'book', best: { pv: ['b1c3', 'g8f6', 'd2d3', 'h7h6', 'h2h3', 'a7a6', 'a2a3', 'd7d6', 'e1g1', 'c6d4'], score: { type: 'cp', value: 10 } }, reply: { pv: ['c5b4', 'c2c3', 'b4a5', 'd2d4', 'e5d4', 'd1b3', 'd8f6', 'e1g1', 'a5b6', 'c1g5'], score: { type: 'cp', value: -6 } } } as ExplainInput, 'white', 'Italian Game: Evans Gambit')).toBe(
      'This is the Evans Gambit. White gives up a pawn to gain a tempo on the bishop. The idea is to build a big white centre. Very aggressive!',
    )
  })
  it('sees a knight heading for the side the king will castle to', () => {
    expect(coachLine({ fenBefore: 'r1bqk2r/1pp1npp1/pbnp3p/8/2BPP3/2N2N1P/P4PP1/R1BQR1K1 w kq - 2 12', uci: 'c3e2', san: 'Ne2', cls: 'best', best: { pv: ['c3e2', 'e7g6', 'e2g3', 'e8g8', 'c1b2', 'g6f4', 'a2a4', 'c6e7', 'a4a5', 'b6a7'], score: { type: 'cp', value: 58 } }, reply: { pv: ['e7g6', 'e2g3', 'e8g8', 'c1b2', 'g6f4', 'a2a4', 'd6d5', 'e4d5', 'f4d5', 'b2a3'], score: { type: 'cp', value: 52 } } } as ExplainInput, 'white')).toBe(
      'Getting ready for a kingside attack. I see!',
    )
  })
  it('sees a pawn only the king guards, and the mate there', () => {
    expect(coachLine({ fenBefore: 'r1bq1r2/1pp2ppk/pbnp2np/8/2BPPN2/5N1P/P4PP1/1RBQR1K1 w - - 8 15', uci: 'f4h5', san: 'Nh5', cls: 'best', best: { pv: ['f4h5', 'f7f5', 'c4d3', 'g6h4', 'f3h4', 'd8h4', 'b1b6', 'c7b6', 'g2g3', 'h4d8'], score: { type: 'cp', value: 96 } }, reply: { pv: ['g6h4', 'b1b6', 'c7b6', 'c4d3', 'h7h8', 'f3h4', 'd8h4', 'c1a3', 'c8d7', 'a3d6'], score: { type: 'cp', value: 82 } } } as ExplainInput, 'white')).toBe(
      'The knight eyes a pawn that only their king guards. Nice!',
    )
  })
  it('says why the pinned pawn can’t take the push', () => {
    expect(coachLine({ fenBefore: 'r1b2r2/1pp1qppk/pbnp2np/7N/2BPP3/B4N1P/P4PP1/1R1QR1K1 b - - 11 16', uci: 'a8b8', san: 'Rb8', cls: 'blunder', best: { pv: ['a6a5', 'e4e5', 'c6b4', 'b1b3', 'c8f5', 'e5d6', 'e7d6', 'b3e3', 'd6d7', 'g2g4'], score: { type: 'cp', value: 146 } }, reply: { pv: ['e4e5', 'g6h4', 'e5d6', 'h4f3', 'd1f3', 'e7g5', 'd6c7', 'c6d4', 'f3d3', 'c8f5'], score: { type: 'cp', value: 487 } } } as ExplainInput, 'white')).toBe(
      'Blunder by your opponent, you can win a pawn. How kind!',
    )
  })
  it('says what stands behind the piece that can’t take back', () => {
    expect(coachLine({ fenBefore: '1r3r2/1p1q2pk/pR1pp2p/4n2N/2B5/B6P/P4PP1/3QR1K1 w - - 0 23', uci: 'e1e5', san: 'Rxe5', cls: 'brilliant', best: { pv: ['e1e5', 'd7f7', 'b6d6', 'f7f2', 'g1h2', 'b7b5', 'c4b3', 'f8f5', 'e5e2', 'f2h4'], score: { type: 'cp', value: 1368 } }, reply: { pv: ['d7f7', 'd1c2', 'h7g8', 'e5e6', 'd6d5', 'h5f6', 'g7f6', 'c4d5', 'b8d8', 'c2d3'], score: { type: 'cp', value: 1354 } }, previous: 'c6e5' } as ExplainInput, 'white')).toBe(
      'You sacrifice the rook to win their queen. Brilliant!!',
    )
  })
  it('tells it by the sides’ names when watching', () => {
    expect(coachLine({ fenBefore: 'r1bq1r2/1pp2ppk/pbnp2np/8/2BPPN2/5N1P/P4PP1/1RBQR1K1 w - - 8 15', uci: 'f4h5', san: 'Nh5', cls: 'best', best: { pv: ['f4h5', 'f7f5', 'c4d3', 'g6h4', 'f3h4', 'd8h4', 'b1b6', 'c7b6', 'g2g3', 'h4d8'], score: { type: 'cp', value: 96 } }, reply: { pv: ['g6h4', 'b1b6', 'c7b6', 'c4d3', 'h7h8', 'f3h4', 'd8h4', 'c1a3', 'c8d7', 'a3d6'], score: { type: 'cp', value: 82 } } } as ExplainInput, null)).toBe('The knight eyes a pawn that only Black’s king guards.')
  })
  it('leaves the long reason to Explain', () => {
    const xray = { fenBefore: '1r3r2/1p1q2pk/pR1pp2p/4n2N/2B5/B6P/P4PP1/3QR1K1 w - - 0 23', uci: 'e1e5', san: 'Rxe5', cls: 'brilliant', best: { pv: ['e1e5', 'd7f7', 'b6d6', 'f7f2', 'g1h2', 'b7b5', 'c4b3', 'f8f5', 'e5e2', 'f2h4'], score: { type: 'cp', value: 1368 } }, reply: { pv: ['d7f7', 'd1c2', 'h7g8', 'e5e6', 'd6d5', 'h5f6', 'g7f6', 'c4d5', 'b8d8', 'c2d3'], score: { type: 'cp', value: 1354 } }, previous: 'c6e5' } as ExplainInput
    expect(explainFor(xray, 'white')?.rows[0].text).toBe('You take back the knight. Their pawn can’t take: your queen x-rays their queen behind it, and your bishop x-rays their rook. If they take, you win the queen. If they don’t, you win the knight for free.')
    const pinned = { fenBefore: 'r1b2r2/1pp1qppk/pbnp2np/7N/2BPP3/B4N1P/P4PP1/1R1QR1K1 b - - 11 16', uci: 'a8b8', san: 'Rb8', cls: 'blunder', best: { pv: ['a6a5', 'e4e5', 'c6b4', 'b1b3', 'c8f5', 'e5d6', 'e7d6', 'b3e3', 'd6d7', 'g2g4'], score: { type: 'cp', value: 146 } }, reply: { pv: ['e4e5', 'g6h4', 'e5d6', 'h4f3', 'd1f3', 'e7g5', 'd6c7', 'c6d4', 'f3d3', 'c8f5'], score: { type: 'cp', value: 487 } } } as ExplainInput
    expect(explainFor(pinned, 'white')?.rows.at(-1)?.text).toBe('You can push the pawn to e5. Their d6 pawn can’t take it, because it’s pinned to the queen. You can win the pawn on d6, and attack their queen too.')
  })
  it('counts one more attacker on a pinned piece', () => {
    const input = { fenBefore: 'r1bqkb1r/ppp2ppp/2n5/1B1pP3/3pn3/5N2/PPP2PPP/RNBQK2R w KQkq - 2 7', uci: 'f3d4', san: 'Nxd4', cls: 'book', best: { pv: ['f3d4', 'f8c5', 'c1e3', 'e8g8', 'd4c6', 'b7c6', 'e3c5', 'e4c5'], score: { type: 'cp', value: 4 } }, reply: { pv: ['f8c5', 'e1g1', 'e8g8', 'b5c6', 'b7c6', 'c1e3', 'd8e8', 'f2f3'], score: { type: 'cp', value: 8 } }, previous: 'e5d4' } as ExplainInput
    expect(coachLine(input, 'black')).toBe('Your opponent takes back the pawn, and piles up on your pinned knight. Careful!')
    expect(explainFor(input, 'black')?.rows[0].text).toBe('Your opponent takes back the pawn, adding one more attacker on your pinned c6 knight.')
    // Without the bishop there's no pin, so it's only a recapture.
    const free = { ...input, fenBefore: input.fenBefore.replace('1B1pP3', '3pP3') }
    expect(coachLine(free, 'black')).not.toContain('pinned')
  })
  it('names no opening the book doesn’t know', () => {
    const names = new Set(book.names.map((n) => n.slice(4)))
    expect(Object.keys(OPENING_IDEAS).filter((n) => !names.has(n))).toEqual([])
  })
})

// Round 2: a loss against the Grob, seen as Black, and what the player said about it. Then a French the player sent back.
describe('round 2, in the player’s words', () => {
  const why = (input: ExplainInput, you: 'white' | 'black') => explainFor(input, you)!.rows.map((r) => r.text).join(' ')
  it('1.g4: names a cheeky opening, instead of promising a pawn', () => {
    const input = { fenBefore: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', uci: 'g2g4', san: 'g4', cls: 'mistake', best: { pv: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'd2d4', 'e5d4', 'f3d4', 'g8f6', 'd4c6', 'd7c6'], score: { type: 'cp', value: 26 } }, reply: { pv: ['d7d5', 'h2h3', 'e7e5', 'd2d4', 'e5d4', 'c2c3', 'h7h5', 'g4g5', 'c7c5', 'c3d4'], score: { type: 'cp', value: -122 } } } as ExplainInput
    expect(coachLine(input, 'black', 'Grob Opening')).toMatch(/^The Grob Opening! /)
    expect(coachLine(input, 'black', 'Grob Opening')).not.toContain('pawn')
  })
  const blocks = { fenBefore: 'r1bqkbnr/ppp2ppp/2n5/3pp3/6P1/1P2P3/P1PP1PBP/RNBQK1NR b KQkq - 0 4', uci: 'f8d6', san: 'Bd6', cls: 'mistake', best: { pv: ['h7h5', 'g4h5', 'e5e4', 'h2h4', 'g8f6', 'b1c3', 'c8g4', 'f2f3', 'g4h5', 'c1b2'], score: { type: 'cp', value: -239 } }, reply: { pv: ['g2d5', 'c8d7', 'b1c3', 'h7h5', 'g4h5', 'd8h4', 'c1b2', 'e8c8', 'd1e2', 'g8f6'], score: { type: 'cp', value: -54 } } } as ExplainInput
  it('4…Bd6: the bishop gets in the way of the queen’s guard, and the pawn falls', () => {
    expect(coachLine(blocks, 'black')).toBe('Careful! Your bishop blocks your queen, so nobody guards that pawn now.')
    expect(why(blocks, 'black')).toContain('Your queen was guarding the d5 pawn, and now the bishop is in the way. They can take it.')
    expect(why(blocks, 'white')).toContain('Their queen was guarding the d5 pawn, and now the bishop is in the way. You can take it.')
  })
  it('4…Bd6: says nothing about it when they have better than taking', () => {
    expect(coachLine({ ...blocks, reply: { ...blocks.reply, pv: ['b1c3', 'g8f6'] } }, 'black')).not.toContain('blocks')
  })
  it('6.Bd3 in the French: blocking the queen can be the best move, and the bishop has a target', () => {
    const input = { fenBefore: 'r1b1kbnr/pp3ppp/1qn1p3/2ppP3/3P4/2P2N2/PP3PPP/RNBQKB1R w KQkq - 3 6', uci: 'f1d3', san: 'Bd3', cls: 'good', best: { pv: ['a2a3', 'c5c4', 'f1e2', 'c6a5', 'b1d2', 'c8d7'], score: { type: 'cp', value: 34 } }, reply: { pv: ['c5d4', 'e1g1', 'c8d7', 'f1e1', 'a8c8', 'b1d2', 'd4c3', 'b2c3', 'c6a5', 'a1b1'], score: { type: 'cp', value: 8 } } } as ExplainInput
    expect(coachLine(input, 'white')).toMatch(/^Your bishop aims at the pawn where their king wants to castle\./)
    expect(why(input, 'white')).toContain('aiming at their h7 pawn')
    expect(coachLine({ ...input, cls: 'inaccuracy' }, 'white')).not.toContain('blocks')
  })
  it('9…Ng4: a knight a pawn can kick, with few squares to go to', () => {
    const input = { fenBefore: 'r1bqk2r/p1p2ppp/2pb1n2/6P1/3B4/1P6/P1PP1P1P/RN1QK1NR b KQkq - 0 9', uci: 'f6g4', san: 'Ng4', cls: 'mistake', best: { pv: ['f6d5', 'd4g7', 'h8g8', 'd1e2', 'c8e6', 'g7e5', 'd8g5', 'g1f3', 'g5g2', 'h1f1'], score: { type: 'cp', value: -159 } }, reply: { pv: ['d4g7', 'h8g8', 'd1e2', 'c8e6', 'g7b2', 'd8g5', 'b1c3', 'g4h2', 'e1c1', 'g5g2'], score: { type: 'cp', value: 27 } } } as ExplainInput
    expect(coachLine(input, 'black')).toContain('A pawn can kick your knight there, and it has few safe squares to go to.')
    expect(why(input, 'black')).toContain('On d5 it has better squares to jump to.')
  })
  it('10…Ne5: the knight could have stayed, because of the fork', () => {
    const input = { fenBefore: 'r1bqk2r/p1p2ppp/2pb4/6P1/3B2n1/1P5P/P1PP1P2/RN1QK1NR b KQkq - 0 10', uci: 'g4e5', san: 'Ne5', cls: 'mistake', best: { pv: ['d8g5', 'h3g4', 'g5d5', 'd1f3', 'd5d4', 'f3c6', 'e8d8', 'b1c3', 'a8b8', 'g1e2'], score: { type: 'cp', value: -11 } }, reply: { pv: ['f2f4', 'e5g6', 'd4g7', 'd8e7', 'd1e2', 'h8g8', 'g7f6', 'g6f4', 'f6e7', 'f4e2'], score: { type: 'cp', value: 112 } } } as ExplainInput
    expect(coachLine(input, 'black')).toBe('You didn’t have to save the knight! If they take it, your queen forks their rook and bishop.')
    expect(why(input, 'black')).toContain('your queen goes to d5 and forks their h1 rook and d4 bishop')
  })
  it('13…Qxe2+: trading queens isn’t taking one back', () => {
    expect(coachLine({ fenBefore: 'r1b1k2r/p1p1qpBp/2pb2n1/6P1/5P2/1P5P/P1PPQ3/RN2K1NR b KQkq - 2 13', uci: 'e7e2', san: 'Qxe2+', cls: 'good', best: { pv: ['h8g8', 'g7f6', 'g6f4', 'f6e7', 'f4e2', 'e7d6', 'e2g1', 'h1g1', 'c7d6', 'h3h4'], score: { type: 'cp', value: 111 } }, reply: { pv: ['g1e2', 'h8g8', 'g7f6', 'c8f5', 'e1d1', 'e8d7', 'e2g3', 'f5e6', 'f4f5', 'e6d5'], score: { type: 'cp', value: 159 } } } as ExplainInput, 'black')).toBe('You trade queens.')
  })
  it('19…Bf3 and 20.Rh3: two bishops in a row, and nobody guards them', () => {
    expect(coachLine({ fenBefore: 'r3k1r1/p1p2p1p/2p2B2/6P1/6bP/1P4b1/P1PP4/RNK4R b q - 4 19', uci: 'g4f3', san: 'Bf3', cls: 'mistake', best: { pv: ['g3d6', 'c1b2', 'e8d7', 'b1c3', 'a8e8', 'a1f1', 'd7c8', 'd2d3', 'g4e6', 'a2a4'], score: { type: 'cp', value: 383 } }, reply: { pv: ['h1h3', 'g3f2', 'h3f3', 'f2h4', 'c1b2', 'h4g5', 'f6g5', 'g8g5', 'f3e3', 'e8f8'], score: { type: 'cp', value: 614 } } } as ExplainInput, 'black')).toContain('Your two bishops are in a row, and their rook can hit both.')
    expect(coachLine({ fenBefore: 'r3k1r1/p1p2p1p/2p2B2/6P1/7P/1P3bb1/P1PP4/RNK4R w q - 5 20', uci: 'h1h3', san: 'Rh3', cls: 'best', best: { pv: ['h1h3', 'g3f2', 'h3f3', 'f2h4', 'c1b2', 'h4g5', 'f6g5', 'g8g5', 'f3e3', 'e8f8'], score: { type: 'cp', value: 614 } }, reply: { pv: ['g3f2', 'h3f3', 'f2h4', 'c1b2', 'h4g5', 'f6g5', 'g8g5', 'f3e3', 'e8f8', 'b1c3'], score: { type: 'cp', value: 592 } } } as ExplainInput, 'black')).toMatch(/^Your opponent skewers the bishop\./)
  })
  it('21.Rxf3: a piece nobody guards is won, whatever falls later', () => {
    expect(coachLine({ fenBefore: 'r3k1r1/p1p2p1p/2pb1B2/6P1/7P/1P3b1R/P1PP4/RNK5 w q - 7 21', uci: 'h3f3', san: 'Rxf3', cls: 'best', best: { pv: ['h3f3', 'g8g6', 'c2c3', 'h7h6', 'c1b2', 'h6g5', 'h4g5', 'e8d7', 'b1a3', 'a8g8'], score: { type: 'cp', value: 643 } }, reply: { pv: ['g8g6', 'c1b2', 'g6f6', 'g5f6', 'e8c8', 'c2c3', 'd8e8', 'f3f1', 'h7h5', 'b3b4'], score: { type: 'cp', value: 620 } } } as ExplainInput, 'black')).toMatch(/^Your opponent wins a bishop\./)
  })
})

// A surprise opening, in the same player's words: "nobody will give up the pawns like this and just develop. they will
// try to save the pawns somehow and fall into their trap". A line of the Grob, seen as Black.
describe('a queen out hunting pawns', () => {
  it('4…c6: leaving a pawn to the queen is fine', () => {
    const input = { fenBefore: 'rn1qkbnr/ppp2ppp/4p3/3p4/2P3b1/1Q6/PP1PPPBP/RNB1K1NR b KQkq - 1 4', uci: 'c7c6', san: 'c6', cls: 'excellent', best: { pv: ['g8e7', 'c4d5', 'e6d5', 'b1c3', 'b8c6', 'c3d5', 'e7d5', 'g2d5', 'd8d7', 'h2h3'], score: { type: 'cp', value: -108 } }, reply: { pv: ['b3b7', 'b8d7', 'b1c3', 'g8e7', 'c4d5', 'e6d5', 'b7b4', 'g4e6', 'b4h4', 'd8b8'], score: { type: 'cp', value: -129 } } } as ExplainInput
    expect(coachLine(input, 'black')).toBe('You leave that pawn to their queen, and that’s fine. Pieces first!')
    expect(explainFor(input, 'black')!.rows[0].text).toBe('Their queen can take the b7 pawn, but you don’t have to save it. She would be busy eating while your pieces come out.')
    // With what they threatened known, that comes first, and the pawn left behind after it.
    const rows = explainFor({ ...input, threat: { pv: ['c4d5', 'e6d5', 'b3d5'], score: { type: 'cp', value: 120 } } }, 'black')!.rows
    expect(rows[0].text).toContain('threat')
    expect(rows[1].text).toContain('you don’t have to save it')
  })
  it('5.Qxb7: the rook she eyes comes first, and only while the player stands better', () => {
    const input = { fenBefore: 'rn1qkbnr/pp3ppp/2p1p3/3p4/2P3b1/1Q6/PP1PPPBP/RNB1K1NR w KQkq - 0 5', uci: 'b3b7', san: 'Qxb7', cls: 'best', best: { pv: ['b3b7', 'b8d7', 'b1c3', 'g8e7', 'c4d5', 'e6d5', 'b7b4', 'g4e6', 'b4h4', 'd8b8'], score: { type: 'cp', value: -129 } }, reply: { pv: ['b8d7', 'b1c3', 'g8e7', 'c4d5', 'e6d5', 'd2d4', 'a8b8', 'b7a6', 'g7g6', 'e2e4'], score: { type: 'cp', value: -116 } } } as ExplainInput
    expect(coachLine(input, 'black')).toBe('Their queen eats a pawn and eyes your rook. Look after it, then get your pieces out!')
    expect(coachLine(input, 'white')).toMatch(/^Your queen eats a pawn and eyes their rook, but your other pieces are still asleep\./)
    expect(coachLine({ ...input, reply: { ...input.reply, score: { type: 'cp', value: 150 } } }, 'black')).not.toContain('eating')
  })
  it('6.Qxc6: nothing else to take, so let her eat', () => {
    const input = { fenBefore: 'r2qkbnr/pQ1n1ppp/2p1p3/3p4/2P3b1/8/PP1PPPBP/RNB1K1NR w KQkq - 1 6', uci: 'b7c6', san: 'Qxc6', cls: 'good', best: { pv: ['b1c3', 'a8c8', 'd2d4', 'g8e7', 'h2h3', 'g4h5', 'g2f3', 'h5g6', 'h3h4', 'h7h5'], score: { type: 'cp', value: -119 } }, reply: { pv: ['a8c8', 'c6b7', 'c8c7', 'b7b3', 'c7c4', 'b1c3', 'f8d6', 'c3b5', 'd6c5', 'd2d3'], score: { type: 'cp', value: -167 } } } as ExplainInput
    expect(coachLine(input, 'black')).toMatch(/^Their queen is busy eating pawns\. .*[Gg]et your pieces out/)
  })
  const saves = { fenBefore: 'rn1qkbnr/ppp2ppp/4p3/3p4/2P3b1/1Q6/PP1PPPBP/RNB1K1NR b KQkq - 1 4', uci: 'b7b6', san: 'b6', cls: 'mistake', best: { pv: ['g8e7', 'c4d5', 'e6d5', 'b1c3', 'b8c6', 'c3d5', 'e7d5', 'g2d5', 'd8d7', 'h2h3'], score: { type: 'cp', value: -108 } }, reply: { pv: ['c4d5', 'e6e5', 'b3g3', 'g8f6', 'g3e5', 'f8e7', 'd2d4', 'e8g8', 'b1c3', 'e7d6'], score: { type: 'cp', value: 60 } } } as ExplainInput
  it('4…b6: saving the pawn is what loses the edge', () => {
    expect(coachLine(saves, 'black')).toBe('You didn’t have to save that pawn. Let their queen eat, and get your pieces out!')
    expect(coachLine(saves, 'white')).toContain('They didn’t have to save that pawn.')
  })
  it('5…b6: a rook lost is the bigger story', () => {
    expect(coachLine({ fenBefore: 'rn1qkbnr/pp2pppp/8/3p4/6b1/1Q6/PP1PPPBP/RNB1K1NR b KQkq - 1 5', uci: 'b7b6', san: 'b6', cls: 'blunder', best: { pv: ['g8f6', 'b1c3', 'e7e6', 'b3b7', 'b8d7', 'c3b5', 'a8c8', 'h2h3', 'g4h5', 'g1f3'], score: { type: 'cp', value: -146 } }, reply: { pv: ['b3d5', 'g4d7', 'd5a8', 'g8f6', 'b1c3', 'e7e5', 'a8b7', 'f8c5', 'e2e3', 'e8g8'], score: { type: 'cp', value: 515 } } } as ExplainInput, 'black')).toMatch(/^You are about to lose a rook\./)
  })
})

// More of the Grob game, in the player's words: "the idea is to attack the e5 pawn with the bishop", "bring out the queen
// in a active square", "my opponent connected the pawns making a pawn chain".
describe('the idea behind a move', () => {
  it('4.b3: a bishop for the long diagonal', () => {
    const input = { fenBefore: 'r1bqkbnr/ppp2ppp/2n5/3pp3/6P1/4P3/PPPP1PBP/RNBQK1NR w KQkq - 1 4', uci: 'b2b3', san: 'b3', cls: 'inaccuracy', best: { pv: ['b1c3', 'h7h5', 'g4h5', 'g8f6', 'd2d3', 'c8e6', 'c1d2', 'd8d7'], score: { type: 'cp', value: -172 } }, reply: { pv: ['h7h5', 'g4h5', 'e5e4', 'h2h4', 'g8f6', 'b1c3', 'c8g4', 'f2f3'], score: { type: 'cp', value: -239 } } } as ExplainInput
    expect(coachLine(input, 'black')).toBe('Their idea is a bishop aiming at your pawn, but the better option was to bring the knight out.')
    expect(explainFor(input, 'black')!.rows.at(-1)).toMatchObject({ label: 'The idea', text: 'The pawn on b3 makes room for their bishop on b2. From there it would aim at your e5 pawn.' })
  })
  it('8…Nf6: the other square also guards the weak pawn', () => {
    const input = { fenBefore: 'r1bqk1nr/p1p2ppp/2pb4/8/3B2P1/1P6/P1PP1P1P/RN1QK1NR b KQkq - 0 8', uci: 'g8f6', san: 'Nf6', cls: 'inaccuracy', best: { pv: ['g8e7', 'd1f3', 'e8g8', 'b1c3', 'c8b7', 'g1e2', 'e7g6', 'e1c1'], score: { type: 'cp', value: -154 } }, reply: { pv: ['d1f3', 'f6g4', 'b1c3', 'e8g8', 'g1e2', 'g4e5', 'd4e5', 'd6e5'], score: { type: 'cp', value: -63 } }, previous: 'b2d4' } as ExplainInput
    expect(coachLine(input, 'black')).toBe('Your knight had a better square, one that also guards a loose pawn.')
    expect(explainFor(input, 'black')!.rows.at(-1)!.text).toBe('On e7, the knight guards your c6 pawn. On f6 it doesn’t, so their queen can come to f3 and attack it.')
  })
  it('9.g5: the queen had an active square', () => {
    expect(coachLine({ fenBefore: 'r1bqk2r/p1p2ppp/2pb1n2/8/3B2P1/1P6/P1PP1P1P/RN1QK1NR w KQkq - 1 9', uci: 'g4g5', san: 'g5', cls: 'inaccuracy', best: { pv: ['d1f3', 'f6g4', 'b1c3', 'e8g8', 'g1e2', 'g4e5', 'd4e5', 'd6e5'], score: { type: 'cp', value: -63 } }, reply: { pv: ['f6d5', 'd4g7', 'h8g8', 'd1e2', 'c8e6', 'g7e5', 'd8g5', 'g1f3'], score: { type: 'cp', value: -159 } } } as ExplainInput, 'black')).toContain('bring the queen out to an active square.')
  })
  it('17.h4: two pawns linked into a chain', () => {
    const input = { fenBefore: 'r1b1k1r1/p1p2p1p/2p2B2/6P1/5b2/1P5P/P1PP4/RN2K2R w KQq - 0 17', uci: 'h3h4', san: 'h4', cls: 'best', best: { pv: ['h3h4', 'h7h6', 'b1c3', 'h6g5', 'h4g5', 'f4g5', 'f6g5', 'g8g5'], score: { type: 'cp', value: 181 } }, reply: { pv: ['h7h6', 'b1c3', 'h6g5', 'h4g5', 'f4g5', 'f6g5', 'g8g5', 'e1c1'], score: { type: 'cp', value: 201 } }, previous: 'd6f4' } as ExplainInput
    expect(coachLine(input, 'black')).toMatch(/^Your opponent connects the pawns into a chain\./)
    expect(explainFor(input, 'black')!.rows[0].text).toBe('Your opponent connects the pawns: the one on h4 guards the one on g5.')
    // …Bxg5 was the threat: a pawn taken, though the same move takes back later in the line.
    const rows = explainFor({ ...input, threat: { pv: ['f4g5', 'f6g5', 'g8g5'], score: { type: 'cp', value: 20 } } }, 'black')!.rows
    expect(rows[0].text).toBe('Your opponent stops your threat to win their g5 pawn with the bishop.')
    expect(rows[1].text).toContain('guards the one on g5')
  })
})

// Round 3, a Smith-Morra loss: "white gambits a pawn and gets very quick development", "that is a passed pawn and my
// bishop also needed a defender … and open lines for the light squared bishop as well", "i missed the sac", "I missed
// they had this b5 move", "we need to actively look for tactics otherwise we miss it".
describe('round 3, in the player’s words', () => {
  it('3.c3 and 6.Bc4: what a gambit is for', () => {
    expect(coachLine({ fenBefore: 'rnbqkbnr/pp1ppppp/8/8/3pP3/8/PPP2PPP/RNBQKBNR w KQkq - 0 3', uci: 'c2c3', san: 'c3', cls: 'book', best: { pv: ['g1f3', 'e7e5', 'c2c3', 'b8c6', 'c3d4', 'e5d4', 'f3d4', 'g8f6'], score: { type: 'cp', value: 11 } }, reply: { pv: ['d4c3', 'b1c3', 'b8c6', 'g1f3', 'e7e6', 'c1f4', 'f8b4', 'a1c1'], score: { type: 'cp', value: -22 } }, previous: 'c5d4' } as ExplainInput, 'white')).toBe('You give up a pawn for fast development. I like it!')
    expect(coachLine({ fenBefore: 'r1bqkbnr/pp1ppppp/2n5/8/4P3/2N5/PP3PPP/R1BQKBNR w KQkq - 1 5', uci: 'g1f3', san: 'Nf3', cls: 'book', best: { pv: ['g1f3', 'd7d6', 'f1c4', 'e7e6', 'e1g1', 'g8f6', 'd1e2', 'f8e7'], score: { type: 'cp', value: -18 } }, reply: { pv: ['e7e6', 'f1d3', 'd7d6', 'e1g1', 'f8e7', 'd1e2', 'g8f6', 'f1d1'], score: { type: 'cp', value: -23 } } } as ExplainInput, 'white')).not.toContain('pieces are out first')
    expect(coachLine({ fenBefore: 'r1bqkbnr/pp1p1ppp/2n5/4p3/4P3/2N2N2/PP3PPP/R1BQKB1R w KQkq - 0 6', uci: 'f1c4', san: 'Bc4', cls: 'best', best: { pv: ['f1c4', 'f8b4', 'e1g1', 'g8f6', 'c3d5', 'e8g8', 'd5b4', 'c6b4'], score: { type: 'cp', value: 60 } }, reply: { pv: ['f8b4', 'f3g5', 'g8h6', 'e1g1', 'e8g8', 'd1h5', 'b4c3', 'b2c3'], score: { type: 'cp', value: 73 } } } as ExplainInput, 'white')).toBe('A pawn down, but your pieces are out first. That’s the deal!')
  })
  it('8.Qe2: room for the rook', () => {
    expect(coachLine({ fenBefore: 'r1bqkb1r/pp3ppp/2nppn2/8/2B1P3/2N2N2/PP3PPP/R1BQ1RK1 w kq - 2 8', uci: 'd1e2', san: 'Qe2', cls: 'best', best: { pv: ['d1e2', 'f8e7', 'f1d1', 'c8d7', 'c1f4', 'e6e5', 'f4g5', 'd7e6'], score: { type: 'cp', value: -9 } }, reply: { pv: ['f8e7', 'f1d1', 'c8d7', 'c1f4', 'e6e5', 'f4g5', 'd7g4', 'e2d3'], score: { type: 'cp', value: -7 } } } as ExplainInput, 'white')).toMatch(/^Your queen steps aside to make room for the rook\./)
  })
  it('11.Nce4: an offer to trade', () => {
    expect(coachLine({ fenBefore: 'r1bq1rk1/pp3ppp/3b1n2/3Pp1N1/2Bn4/2N5/PP3PPP/R1BQR1K1 w - - 5 11', uci: 'c3e4', san: 'Nce4', cls: 'good', best: { pv: ['c1e3', 'f6g4', 'g5e4', 'g4e3', 'f2e3', 'd4f5', 'd1e2', 'a7a6'], score: { type: 'cp', value: 1 } }, reply: { pv: ['c8f5', 'c1f4', 'f5e4', 'g5e4', 'f6e4', 'e1e4', 'a8c8', 'c4f1'], score: { type: 'cp', value: -40 } } } as ExplainInput, 'black')).toMatch(/^Their knight wants to trade itself for your bishop\./)
  })
  it('15.d6: one pawn, two jobs', () => {
    const input = { fenBefore: 'rbb1r1k1/pp2Bppp/1q6/3Pp3/2BnN3/8/PP3PPP/R2QR1K1 w - - 5 15', uci: 'd5d6', san: 'd6', cls: 'best', best: { pv: ['d5d6', 'b8d6', 'e7d6', 'c8f5', 'd6c5', 'b6c6', 'e4g5', 'c6c5'], score: { type: 'cp', value: 429 } }, reply: { pv: ['b8d6', 'e7d6', 'c8f5', 'd6c5', 'b6c6', 'e4g5', 'c6c5', 'c4f7'], score: { type: 'cp', value: 416 } } } as ExplainInput
    expect(coachLine(input, 'white')).toBe('One little pawn, two jobs: it guards your bishop and opens the line for the other one. Lovely!')
    expect(explainFor(input, 'white')!.rows[0].text).toContain('It guards your e7 bishop, which keeps their king short of squares, and it opens the line for your c4 bishop, all the way to f7.')
    // With their threat on the bishop known, that comes first and the two jobs after it.
    const rows = explainFor({ ...input, threat: { pv: ['e8e7'], score: { type: 'cp', value: -100 } } }, 'white')!.rows
    expect(rows[0].text).toContain('threat')
    expect(rows[1].text).toMatch(/^The pawn on d6 does two jobs\. .* And it’s a passed pawn, close to queening\.$/)
  })
  it('16.Qa4: a sacrifice missed, and what the queen ran into', () => {
    const input = { fenBefore: 'rbb1r1k1/pp2Bppp/3P4/4p3/2BnN3/8/Pq3PPP/R2QR1K1 w - - 0 16', uci: 'd1a4', san: 'Qa4', cls: 'blunder', best: { pv: ['c4f7', 'g8h8', 'f7e8', 'c8f5', 'd6d7', 'b8c7', 'a1c1', 'c7a5'], score: { type: 'cp', value: 915 } }, reply: { pv: ['b7b5', 'c4f7', 'g8f7', 'a4d1', 'c8f5', 'e4g5', 'f7g6', 'g5f3'], score: { type: 'cp', value: -17 } }, previous: 'b6b2' } as ExplainInput
    expect(coachLine(input, 'white')).toMatch(/^You had a brilliant move, a bishop sacrifice! .*wins\.$/)
    expect(explainFor(input, 'white')!.rows.at(-1)).toMatchObject({ label: 'Why', text: 'They can push the pawn to b5, which hits your queen and your c4 bishop at once.' })
  })
  it('19…Nxa1: a whole rook is no trade', () => {
    expect(coachLine({ fenBefore: 'rbb1r1k1/p3Bppp/3P4/1q2p3/4N3/2Q5/P1n2PPP/R3R1K1 b - - 3 19', uci: 'c2a1', san: 'Nxa1', cls: 'good', best: { pv: ['b5a4', 'e4c5', 'a4c6', 'c3c2', 'b8d6', 'e7d6', 'c6d6', 'c5e4'], score: { type: 'cp', value: -52 } }, reply: { pv: ['e4f6', 'g8h8', 'f6e8', 'b5e8', 'e1e5', 'b8d6', 'e7d6', 'c8e6'], score: { type: 'cp', value: -9 } } } as ExplainInput, 'white')).toMatch(/^Your opponent takes the rook\./)
  })
  it('20.Rxa1: a knight sacrifice before taking back', () => {
    const input = { fenBefore: 'rbb1r1k1/p3Bppp/3P4/1q2p3/4N3/2Q5/P4PPP/n3R1K1 w - - 0 20', uci: 'e1a1', san: 'Rxa1', cls: 'blunder', best: { pv: ['e4f6', 'g8h8', 'f6e8', 'b5e8', 'e1e5', 'b8d6', 'e7d6', 'c8e6'], score: { type: 'cp', value: -9 } }, reply: { pv: ['c8f5', 'a1d1', 'b5a4', 'e4f6', 'g7f6', 'c3d2', 'b8d6', 'd2d6'], score: { type: 'cp', value: -536 } }, previous: 'c2a1' } as ExplainInput
    expect(coachLine(input, 'white')).toBe('Don’t rush to take back. You had a brilliant move, a knight sacrifice!')
    expect(coachLine(input, 'black')).toMatch(/^Your opponent missed a brilliant move\./)
    const taken = { pv: ['c3g3', 'c8g4', 'g3g4', 'g8h8', 'e7f6'], score: { type: 'mate', value: 3 } } as const
    expect(explainFor({ ...input, bestTake: { ...taken, pv: [...taken.pv] } }, 'white')!.rows.at(-1)!.text).toBe('Your knight could go to f6 with check, hitting their king and e8 rook at once. If they take the knight, it’s mate in 3. Before you take back, look at your checks first.')
  })
  it('21.Qg3: the same sacrifice, too late to be Brilliant', () => {
    expect(coachLine({ fenBefore: 'rb2r1k1/p2bBppp/3P4/1q2p3/4N3/2Q5/P4PPP/R5K1 w - - 1 21', uci: 'c3g3', san: 'Qg3', cls: 'mistake', best: { pv: ['e4f6', 'g8h8', 'a2a4', 'b5b7', 'f6e8', 'd7e8', 'c3e5', 'h8g8'], score: { type: 'cp', value: -174 } }, reply: { pv: ['g8h8', 'g3h4', 'd7f5', 'e7f6', 'f5g6', 'f6g7', 'h8g7', 'h4f6'], score: { type: 'cp', value: -342 } } } as ExplainInput, 'white')).toBe('You missed a knight sacrifice with check, hitting their king and rook. Checks first, always!')
  })
})
