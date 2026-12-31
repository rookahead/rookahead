import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import type { MoveClass } from './classify'
import { acceptable, mistakesFromGame, notCleared } from './mistakes'
import type { CachedReview } from './reviewCache'
import type { SharedGame } from './share'
import type { Score } from './uci'

const cp = (value: number): Score => ({ type: 'cp', value })
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

/** 1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6?? 4. d3?: White misses Qxf7# on move 4. */
function scholars(orientation: 'white' | 'black', classes: MoveClass[] = ['book', 'book', 'good', 'good', 'good', 'blunder', 'miss']): SharedGame {
  const chess = new Chess()
  const moves = ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'd3'].map((san) => chess.move(san).lan)
  return {
    startFen: START,
    moves,
    headers: { White: 'You', Black: 'Rookahead Level 2' },
    orientation,
    review: {
      depth: 16,
      scores: [cp(30), cp(30), cp(30), cp(10), cp(20), cp(-20), { type: 'mate', value: 1 }, cp(-30)],
      bestMoves: ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g7g6', 'h5f7'],
      classes,
    },
  }
}

const entry: CachedReview = { token: 't', white: 'You', black: 'Rookahead Level 2', accuracy: { white: 90, black: 40 }, brilliant: { white: 0, black: 0 }, at: Date.UTC(2026, 9, 18) }

describe('mistakesFromGame', () => {
  it('uses the orientation side, and leaves out what makes no puzzle', () => {
    // Black walked into it: any safe move was the answer.
    expect(mistakesFromGame('k', entry, scholars('black'))).toEqual([])
    const [m, ...rest] = mistakesFromGame('k', entry, scholars('white'))
    expect(rest).toEqual([])
    expect(m).toMatchObject({
      id: 'k#6',
      gameKey: 'k',
      ply: 7,
      fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
      played: 'd2d3',
      playedSan: 'd3',
      best: 'h5f7',
      bestSan: 'Qxf7#',
      bestScore: { type: 'mate', value: 1 },
      playedScore: cp(-30),
      cls: 'miss',
      type: 'missedMate',
      color: 'white',
      opponent: 'Rookahead Level 2',
    })
  })

  it('skips moves without a best move, and good moves', () => {
    const g = scholars('white')
    g.review!.bestMoves[6] = null
    expect(mistakesFromGame('k', entry, g)).toEqual([])
    expect(mistakesFromGame('k', entry, scholars('white', ['book', 'book', 'good', 'good', 'good', 'blunder', 'inaccuracy']))).toEqual([])
  })

  it('skips games without a review', () => {
    const g = scholars('white')
    delete g.review
    expect(mistakesFromGame('k', entry, g)).toEqual([])
  })
})

describe('acceptable', () => {
  it('takes moves that would have been Good or better', () => {
    expect(acceptable(cp(0), cp(0), 'white')).toBe(true)
    expect(acceptable(cp(0), cp(-20), 'white')).toBe(true)
    expect(acceptable(cp(0), cp(-60), 'white')).toBe(false)
    expect(acceptable(cp(0), cp(20), 'black')).toBe(true)
    expect(acceptable(cp(0), cp(60), 'black')).toBe(false)
    expect(acceptable({ type: 'mate', value: 3 }, cp(900), 'white')).toBe(true)
    expect(acceptable({ type: 'mate', value: 3 }, cp(100), 'white')).toBe(false)
  })
})

describe('tactics', () => {
  const queen = (lines?: string[]) => {
    const shared = scholars('white')
    shared.review!.scores[6] = cp(900)
    shared.review!.bestMoves[6] = 'h5e5'
    return mistakesFromGame('k', { ...entry, lines }, shared).map((m) => m.type)
  }

  it('reads what the saved lines win', () => {
    const lines = (best: string) => ['', '', '', '', '', '', best, 'a7a6']
    expect(queen(lines('h5e5 c6e5'))).toEqual([])
    expect(queen(lines('h5f7 e8f7'))).toEqual([])
    expect(queen(lines('c4f7 e8e7 h5e5 c6e5'))).toEqual([])
  })

  it('goes by the best move alone on older reviews', () => expect(queen()).toEqual([]))
})

describe('notCleared', () => {
  const [m] = mistakesFromGame('k', entry, scholars('white'))

  it('leaves out a cleared type in the games it was cleared from', () => {
    expect(notCleared(m, undefined)).toBe(true)
    expect(notCleared(m, { missedMate: { at: 1, games: ['k'] } })).toBe(false)
  })

  it('keeps other types, and the same type from games reviewed since', () => {
    expect(notCleared(m, { missedTactic: { at: 1, games: ['k'] } })).toBe(true)
    expect(notCleared(m, { missedMate: { at: 1, games: ['older'] } })).toBe(true)
  })
})
