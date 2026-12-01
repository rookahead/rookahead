import { describe, expect, it } from 'vitest'
import { gameAccuracy } from './classify'
import { accuracyByPhase, gamePhases, phaseAccuracy, phasesOf, weakestPhase } from './phases'
import type { SharedGame } from './share'
import { mainline, treeFromPgn } from './tree'
import type { Score } from './uci'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const cp = (value: number): Score => ({ type: 'cp', value })

function game(startFen: string, moves: string[], scores: Score[]): SharedGame {
  return { startFen, moves, headers: {}, orientation: 'white', review: { depth: 18, scores, bestMoves: moves.map(() => null), classes: moves.map(() => 'best') } }
}

// Knights out and back, again and again: 24 plies, nothing traded.
const SHUFFLE = Array.from({ length: 6 }, () => ['g1f3', 'g8f6', 'f3g1', 'f6g8']).flat()

// lichess.org/q7ZvsdUF with Lichess's own evals (centipawns, # for mate), to match its phases and their accuracy.
const REAL = mainline(
  treeFromPgn(
    'd4 d5 c4 c6 Nc3 e6 e4 Nd7 exd5 cxd5 cxd5 exd5 Nxd5 Nb6 Bb5+ Bd7 Qe2+ Ne7 Nxb6 Qxb6 Bxd7+ Kxd7 Nf3 Qa6 Ne5+ Ke8 Qf3 f6 Nd3 Qc6 Qe2 Kf7 O-O Kg8 Bd2 Re8 Rac1 Nf5 Be3 Qe6 Rfe1 g6 b3 Bd6 Qd2 Kf7 Bf4 Qd7 Bxd6 Nxd6 Nc5 Rxe1+ Rxe1 Qc6 f3 Re8 Rxe8 Nxe8 Kf2 Nc7 Qb4 b6 Qc4+ Nd5 Nd3 Qe6 Nb4 Ne7 Qxe6+ Kxe6 Ke3 Kd6 g3 h6 Kd3 h5 Nc2 Kd5 a3 Nc6 Ne3+ Kd6 h4 Nd8 g4 Ne6 Ke4 Ng7 Nc4+ Ke6 d5+ Kd7 a4 g5 gxh5 Nxh5 hxg5 fxg5 Kf5 Nf4 Ne3 Nh3 Kg4 Ng1 Nc4 Kc7 Nd2 Kd6 Kxg5 Kxd5 f4 Nh3+ Kg4 Nf2+ Kf3 Nd3 Ke3 Nc5 Kf3 Ke6 Ke3 Kf5 Kd4 Ne6+ Kc4'
      .split(' ')
      .map((san, i) => (i % 2 ? san : `${i / 2 + 1}. ${san}`))
      .join(' '),
  ).tree,
)
const REAL_EVALS =
  '8 7 10 14 2 9 5 85 96 98 88 87 81 88 82 90 79 160 146 151 149 160 151 150 164 190 44 61 59 54 -34 158 142 183 177 340 169 200 120 167 147 200 92 102 95 95 61 79 72 201 190 183 106 108 93 101 101 107 100 105 103 118 117 116 83 95 90 94 94 93 88 102 79 120 114 124 108 133 100 156 198 179 167 227 225 209 207 192 173 243 219 234 201 342 318 342 307 323 270 313 279 303 286 277 215 213 8 8 8 8 21 54 42 57 25 63 8 8 8 8 8 8 8 8 8'
const realScores: Score[] = [cp(15), ...REAL_EVALS.split(' ').map((e): Score => (e[0] === '#' ? { type: 'mate', value: Number(e.slice(1)) } : cp(Number(e))))]

describe('phasesOf', () => {
  it('starts the phases where Lichess does', () => {
    const phases = phasesOf(REAL.map((n) => n.fen))
    expect(phases.indexOf('middlegame')).toBe(22)
    expect(phases.indexOf('endgame')).toBe(53)
  })

  it('stays in the opening while nothing is traded or developed for good', () => {
    expect(phasesOf([START, START])).toEqual(['opening', 'opening'])
  })
})

describe('accuracyByPhase', () => {
  const evals = Object.fromEntries(REAL.map((n, i) => [n.fen, { score: realScores[i], depth: 18, bestMove: null, pv: [] }]))

  it("gives each phase the weights its moves have in the game's accuracy", () => {
    const rounded = accuracyByPhase(REAL, evals).map(({ phase, accuracy }) => [phase, accuracy.white!.toFixed(1), accuracy.black!.toFixed(1)])
    expect(rounded).toEqual([
      ['opening', '98.2', '92.9'],
      ['middlegame', '83.1', '82.8'],
      ['endgame', '91.3', '94.0'],
    ])
    const total = gameAccuracy(REAL, evals)
    expect([Math.round(total.white!), Math.round(total.black!)]).toEqual([90, 90])
  })

  it("is the game's accuracy when it's all one phase", () => {
    const opening = REAL.slice(0, 22)
    expect(accuracyByPhase(opening, evals)).toEqual([{ phase: 'opening', accuracy: gameAccuracy(opening, evals) }])
  })

  it('is the same for a saved review', () => {
    const saved = game(START, REAL.slice(1).map((n) => n.uci!), realScores)
    for (const { phase, accuracy } of accuracyByPhase(REAL, evals)) {
      expect(gamePhases(saved, 'white')[phase]).toBeCloseTo(accuracy.white!)
      expect(gamePhases(saved, 'black')[phase]).toBeCloseTo(accuracy.black!)
    }
  })

  it('leaves out phases the game never reached, and waits for the whole review', () => {
    expect(accuracyByPhase(REAL.slice(0, 40), evals).map((p) => p.phase)).toEqual(['opening', 'middlegame'])
    expect(accuracyByPhase(REAL, {})).toEqual([])
  })
})

describe('gamePhases', () => {
  it('keeps a game with nothing traded in the opening', () => {
    const phases = gamePhases(game(START, SHUFFLE, SHUFFLE.map(() => cp(0)).concat(cp(0))), 'white')
    expect(phases).toEqual({ opening: 100, middlegame: null, endgame: null })
  })

  it('counts a position with six or fewer pieces as the endgame, from the first move', () => {
    const phases = gamePhases(game('4k3/8/8/8/8/8/4K3/R6R w - - 0 1', ['a1a2', 'e8d8', 'a2a1'], [cp(500), cp(500), cp(500), cp(500)]), 'white')
    expect(phases).toEqual({ opening: null, middlegame: null, endgame: 100 })
  })

  it("scores each move from the mover's side", () => {
    // White's first move throws away a won position; Black's reply is fine.
    const thrown = game(START, ['e2e4', 'e7e5'], [cp(600), cp(-300), cp(-300)])
    expect(gamePhases(thrown, 'white').opening).toBeLessThan(40)
    expect(gamePhases(thrown, 'black').opening).toBe(100)
  })

  it('is empty for a game without its review', () => {
    expect(gamePhases({ startFen: START, moves: ['e2e4'], headers: {}, orientation: 'white' }, 'white').opening).toBeNull()
  })

  it('reads a game once for each side', () => {
    const shared = game(START, ['e2e4', 'e7e5'], [cp(20), cp(10), cp(15)])
    expect(gamePhases(shared, 'white')).toBe(gamePhases(shared, 'white'))
    expect(gamePhases(shared, 'black')).not.toBe(gamePhases(shared, 'white'))
  })
})

describe('phaseAccuracy', () => {
  it("averages the games' own, and leaves out phases no game reached", () => {
    const steady = game(START, SHUFFLE.slice(0, 4), [cp(0), cp(0), cp(0), cp(0), cp(0)])
    const blunder = game(START, ['e2e4', 'e7e5'], [cp(600), cp(-300), cp(-300)])
    const acc = phaseAccuracy([
      { game: steady, color: 'white' },
      { game: blunder, color: 'white' },
    ])
    expect(acc.opening).toBeCloseTo((gamePhases(steady, 'white').opening! + gamePhases(blunder, 'white').opening!) / 2)
    expect(acc.middlegame).toBeNull()
    expect(acc.endgame).toBeNull()
  })
})

describe('weakestPhase', () => {
  // The real game's opening and the start of its middlegame, White's middlegame moves throwing away a pawn each.
  const slipping = () => game(START, REAL.slice(1, 29).map((n) => n.uci!), REAL.slice(0, 29).map((_, i) => cp(i < 22 ? 0 : -100 * (i - 21))))

  it('waits for five reviewed games', () => {
    expect(weakestPhase(Array.from({ length: 4 }, () => ({ game: slipping(), color: 'white' as const })))).toBeNull()
  })

  it('names the phase that costs the most once there are enough games', () => {
    const weakest = weakestPhase(Array.from({ length: 5 }, () => ({ game: slipping(), color: 'white' as const })))
    expect(weakest?.phase).toBe('middlegame')
    expect(weakest!.accuracy).toBeLessThan(100)
  })

  it('leaves out a phase reached in fewer than three games', () => {
    const quiet = game(START, SHUFFLE.slice(0, 4), [cp(0), cp(0), cp(0), cp(0), cp(0)])
    const games = [slipping(), slipping(), quiet, quiet, quiet].map((g) => ({ game: g, color: 'white' as const }))
    // Only the opening is reached in three or more: nothing to compare it with.
    expect(weakestPhase(games)).toBeNull()
  })
})
