import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import openings from '../data/openings.json'
import { classifyGame, type ReviewedPosition } from './classify'
import { coachHint, coachThreat, coachWords, DEFAULT_COACH_SETUP, herMoveWords, judgeMove, loadCoachSetup, modeOf, nodWords, saveCoachSetup, stopsFor, threatFen, VERDICT_POSITIONS, whyWords, type CoachInput } from './coachPlay'
import centerGame from './fixtures/backup-melonlord-center-game.json'
import kasparov from './fixtures/backup-kasparov-topalov.json'
import melonlord from './fixtures/backup-melonlord.json'
import rilt from './fixtures/backup-melonlord-rilt.json'
import { makeBook } from './openings'
import { mainline, treeFromPgn, type MoveNode } from './tree'

const book = makeBook(openings)
const GAMES = [centerGame, kasparov, melonlord, rilt].map((g) => ({ line: mainline(treeFromPgn(g.pgn).tree), evals: g.evals as unknown as Record<string, ReviewedPosition> }))

/** Every move of the fixture games that has its lines, as Coach would look at it. */
function eachMove(look: (input: CoachInput, node: MoveNode) => void) {
  for (const { line, evals } of GAMES)
    for (let i = 1; i < line.length; i++) {
      const review = judgeMove(line.slice(0, i + 1), evals, book.isBook)
      const [best, reply] = [evals[line[i - 1].fen], evals[line[i].fen]]
      if (review && best?.pv.length && reply) look({ fenBefore: line[i - 1].fen, uci: line[i].uci!, cls: review.cls, best, reply }, line[i])
    }
}

describe('the verdict on a move as it’s played', () => {
  it('is the review’s, from the last few positions alone', () => {
    let moves = 0
    for (const { line, evals } of GAMES) {
      const review = classifyGame(line, evals, book.isBook)
      for (let i = 1; i < line.length; i++) {
        const recent = Object.fromEntries(line.slice(0, i + 1).slice(-VERDICT_POSITIONS).flatMap((n) => (evals[n.fen] ? [[n.fen, evals[n.fen]]] : [])))
        expect(`${line[i].id} ${judgeMove(line.slice(0, i + 1), recent, book.isBook)?.cls}`).toBe(`${line[i].id} ${review.moves[line[i].id]?.cls}`)
        moves++
      }
    }
    expect(moves).toBeGreaterThan(200)
    // It grades every move of four games: more than the usual five seconds on a busy computer.
  }, 30_000)
})

describe('the modes', () => {
  it('each stops for less than the one before, and a Miss counts with the mistakes', () => {
    const marks = ['blunder', 'mistake', 'miss', 'inaccuracy', 'good'] as const
    expect(marks.map((c) => stopsFor('easy', c))).toEqual([true, true, true, true, false])
    expect(marks.map((c) => stopsFor('medium', c))).toEqual([true, true, true, false, false])
    expect(marks.map((c) => stopsFor('hard', c))).toEqual([true, false, false, false, false])
    expect(marks.map((c) => stopsFor('hardcore', c))).toEqual([false, false, false, false, false])
  })

  it('a game from before the modes gets the mode that stops for the same', () => {
    expect([{ stop: 'slips' }, { stop: 'mistakes' }, { stop: 'blunders' }, {}].map(modeOf)).toEqual(['easy', 'medium', 'hard', 'medium'])
    expect(modeOf({ mode: 'hardcore', stop: 'slips' })).toBe('hardcore')
  })

  it('is remembered, with a default for anything unreadable', () => {
    const data = new Map<string, string>()
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) } as unknown as Storage
    expect(loadCoachSetup(storage)).toEqual(DEFAULT_COACH_SETUP)
    saveCoachSetup({ mode: 'hard', color: 'black' }, storage)
    expect(loadCoachSetup(storage)).toEqual({ mode: 'hard', color: 'black' })
    // From before the modes: what it stopped for picks the mode; Random is White now.
    data.set('rookahead.coachSetup.v1', '{"level":4,"color":"random","stop":"slips"}')
    expect(loadCoachSetup(storage)).toEqual({ mode: 'easy', color: 'white' })
    data.set('rookahead.coachSetup.v1', '{"mode":"nope"}')
    expect(loadCoachSetup(storage)).toEqual(DEFAULT_COACH_SETUP)
    data.set('rookahead.coachSetup.v1', '{')
    expect(loadCoachSetup(storage)).toEqual(DEFAULT_COACH_SETUP)
  })
})

describe('what she says with her move', () => {
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
  it('says what it does, never a bare move', () => {
    expect(herMoveWords(START, 'g1f3', [], 'medium')).toBe('My knight comes out.')
    expect(herMoveWords(START, 'e2e4', [], 'medium')).toBe('I push my pawn to e4.')
    // 1.e4 d5: she takes.
    expect(herMoveWords('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2', 'e4d5', [], 'hard')).toBe('I take your d5 pawn.')
    // Scholar's mate.
    expect(herMoveWords('r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 2 3', 'f3f7', [], 'medium')).toBe('That’s checkmate, sorry!')
  })

  it('names what her move attacks in Easy and Medium, not in Hard', () => {
    // 1.e4 e5 2.Nf3 Nc6, then her 3.Bb5: in Hard, only that it came out.
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3'
    expect(herMoveWords(fen, 'f1b5', [], 'hard')).toBe('My bishop joins the game.')
  })
})

describe('a nod', () => {
  it('names an opening as it starts, else nods by the verdict, and says nothing for the rest', () => {
    expect(nodWords('book', 3, 'Italian Game')).toBe('The Italian Game.')
    expect(nodWords('best', 0)).toBe('Best move.')
    expect(nodWords('best', 2)).toBe('Spot on.')
    expect(nodWords('blunder', 2)).toBeUndefined()
    expect(nodWords(undefined, 2)).toBeUndefined()
  })
})

describe('what she says', () => {
  // 18…Re8 in the game Coach was designed on: Nf6 forks the queen and the rook.
  const fork: CoachInput = {
    fenBefore: '2kr1b1r/pppq3p/6p1/4pbB1/4N3/3P1Q1P/PPP2P1K/R3R3 b - - 1 18',
    uci: 'd8e8',
    cls: 'mistake',
    best: { pv: ['f8e7', 'f3g3', 'd8f8'], score: { type: 'cp', value: -56 } },
    reply: { pv: ['e4f6', 'f8d6', 'g5f4', 'd7e6', 'f6e8', 'h8e8'], score: { type: 'cp', value: 94 } },
  }

  it('says what your move lets her do, as hers to play, with an arrow', () => {
    const said = coachWords(fork)!
    expect(said.words).toBe('My knight can go to f6 and fork your queen and rook.')
    expect(said.threat).toEqual(['e4', 'f6'])
  })

  it('praises what a special move did, and stays quiet about ordinary ones', () => {
    const pin: CoachInput = {
      fenBefore: '2k2br1/pppq3p/5Bp1/4Rb2/8/3P1Q1P/PPP2P1K/4R3 b - - 2 23',
      uci: 'f8d6',
      cls: 'great',
      best: { pv: ['f8d6', 'd3d4'], score: { type: 'cp', value: 61 } },
      reply: { pv: ['d3d4', 'd6e5'], score: { type: 'cp', value: 61 } },
    }
    expect(coachWords(pin)).toEqual({ title: 'The only move!', words: 'You pinned my rook to my king.' })
    for (const cls of ['best', 'excellent', 'good', 'book', 'forced'] as const) expect(coachWords({ ...pin, cls })).toBeNull()
  })

  it('a mate she has is what’s wrong, and a mate you had is told without the move', () => {
    const mated: CoachInput = {
      fenBefore: 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2',
      uci: 'g2g4',
      cls: 'blunder',
      best: { pv: ['e2e4'], score: { type: 'cp', value: -60 } },
      reply: { pv: ['d8h4'], score: { type: 'mate', value: -1 } },
    }
    expect(coachWords(mated)!.words).toBe('My queen can go to h4, and that’s checkmate.')
    const had: CoachInput = {
      fenBefore: 'r2q1bkr/pp1n2pp/2p5/4P3/6n1/2N5/PPP1Q1PP/R1B1K2R w KQ - 0 12',
      uci: 'e2g4',
      cls: 'blunder',
      best: { pv: ['e2c4'], score: { type: 'mate', value: 1 } },
      reply: { pv: ['d8e7', 'g4c4', 'e7f7', 'c4f7'], score: { type: 'cp', value: 128 } },
    }
    expect(coachWords(had)).toEqual({ title: 'You had mate!', words: 'It was checkmate in one. Look at every check.' })
  })

  it('never names your better move, and every arrow is a move she can play', () => {
    let spoke = 0
    eachMove((input, node) => {
      const said = coachWords(input)
      if (!said) return
      spoke++
      expect(said.words).not.toMatch(/undefined|null|the the|your your|my my| {2}/)
      const where = input.best.pv[0].slice(2, 4)
      // Her own move may go to the same square, and a piece of yours may be named on it.
      const hers = said.threat ? said.words.split(/[.,]/)[0] : ''
      if (!['great', 'brilliant'].includes(input.cls) && input.best.pv[0] !== input.uci) expect(`${node.id}: ${said.words.replace(hers, '')}`).not.toMatch(new RegExp(`(can|could|should) (go|move) to ${where}`))
      if (said.threat) expect(new Chess(node.fen).moves({ verbose: true }).some((m) => m.from === said.threat![0] && m.to === said.threat![1])).toBe(true)
    })
    expect(spoke).toBeGreaterThan(50)
  }, 30_000)

  it('praise never says what to play next', () => {
    eachMove((input) => {
      if (input.cls !== 'great' && input.cls !== 'brilliant') return
      const next = input.reply.pv[1]
      const said = coachWords(input)!
      expect(said.threat).toBeUndefined()
      if (next) expect(said.words).not.toContain(next.slice(2, 4))
    })
  }, 30_000)
})

describe('what she threatens', () => {
  // From a game with Coach: 14…Bxc4 15.Bxc4, and the knight on g5 and the bishop both look at f7.
  const input: CoachInput = {
    fenBefore: 'r2r1bk1/1ppq1ppp/p1n1bn2/4p1N1/PPN1P3/2P3PP/2Q2P2/1RB1KB1R b K - 3 14',
    uci: 'e6c4',
    cls: 'blunder',
    best: { pv: ['b7b5', 'c4e3', 'a6a5'], score: { type: 'cp', value: 11 } },
    reply: { pv: ['f1c4', 'f8b4', 'c1e3', 'c6d4', 'e3d4', 'e5d4', 'c3b4'], score: { type: 'cp', value: 391 } },
  }
  const afterMove = 'r2r1bk1/1ppq1ppp/p1n2n2/4p1N1/PPb1P3/2P3PP/2Q2P2/1RB1KB1R w K - 0 15'
  const passed = threatFen(afterMove, 'f1c4')!
  const threat = coachThreat(passed, { pv: ['g5f7', 'd7f7', 'c4f7', 'g8h8', 'f7d5', 'f6d5', 'e4d5', 'd8d5'], score: { type: 'cp', value: 674 } })!

  it('is found by handing her the move back, and shows every piece in it', () => {
    expect(passed.split(' ')[1]).toBe('w')
    expect(threat.words).toBe('My knight and bishop both aim at your f7 pawn.')
    expect(threat.target).toBe('f7')
    expect([...threat.arrows].sort()).toEqual([['c4', 'f7'], ['g5', 'f7']])
    expect(whyWords(afterMove, 'f1c4', input.reply.pv.slice(1), threat)).toEqual(threat)
  })

  it('is the reason she stops you when her reply only takes back: an even trade isn’t', () => {
    // Asked first without it, it says there's more to look for, and nothing about the trade winning anything.
    expect(coachWords(input)!.vague).toBe(true)
    const said = coachWords(input, threat)!
    expect(said.words).toBe('My bishop can take your bishop on c4. Then my knight and bishop both aim at your f7 pawn.')
    expect(said).toMatchObject({ threat: ['f1', 'c4'], ring: 'f7' })
    expect(said.vague).toBeUndefined()
  })

  it('needs her reply to be part of it, and something to be won', () => {
    expect(coachWords(input, { ...threat, arrows: [['g5', 'f7']] })!.words).not.toContain('f7')
    expect(coachThreat(passed, { pv: ['h3h4', 'h7h6'], score: { type: 'cp', value: 300 } })).toBeNull()
  })

  it('a fork on the board comes before what’s next', () => {
    const fen = '2k1rb1r/pppq3p/6p1/4pbB1/4N3/3P1Q1P/PPP2P1K/R3R3 w - - 2 19'
    const why = whyWords(fen, 'e4f6', ['f8d6', 'g5f4'], threat)!
    expect(why.words).toBe('My knight forks your queen and rook.')
    expect([...why.arrows].sort()).toEqual([['f6', 'd7'], ['f6', 'e8']])
  })

  it('there’s none to look for after a check or a mate', () => {
    expect(threatFen('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2', 'd8h4')).toBeNull()
    expect(threatFen('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'a1a8')).toBeNull()
  })
})

describe('hints', () => {
  const fen = '2kr1b1r/pppq3p/6p1/4pbB1/4N3/3P1Q1P/PPP2P1K/R3R3 b - - 1 18'
  const best = { pv: ['f8e7', 'f3g3', 'd8f8'], score: { type: 'cp' as const, value: -56 } }

  it('give the idea, then the piece, then the move', () => {
    expect(coachHint(fen, best, 1)).toEqual({ title: 'Here’s a clue.', words: 'Your rook on d8 is in danger.' })
    expect(coachHint(fen, best, 2)).toEqual({ title: 'Use your bishop.', words: 'The one on f8.', ring: 'f8' })
    expect(coachHint(fen, best, 3)).toMatchObject({ title: 'Bishop to e7.', arrow: ['f8', 'e7'] })
  })

  it('the first one never says which move, on any position', () => {
    eachMove(({ fenBefore, best: line }) => {
      const first = coachHint(fenBefore, line, 1)
      expect(first?.words).toBeTruthy()
      expect(first!.ring ?? first!.arrow).toBeUndefined()
      expect(coachHint(fenBefore, line, 2)?.ring).toBe(line.pv[0].slice(0, 2))
      expect(coachHint(fenBefore, line, 3)?.arrow).toEqual([line.pv[0].slice(0, 2), line.pv[0].slice(2, 4)])
    })
  }, 30_000)
})
