import { describe, expect, it } from 'vitest'
import { readRatings, readTotals, withLichess } from './lichessRatings'
import type { MyGame } from './myGames'
import { perfsFor, perfStats, withTotals } from './profile'

const at = (m: number, d: number, h = 12) => Date.UTC(2026, m, d, h)
const account = { count: { all: 131, win: 70 }, perfs: { blitz: { games: 40, rating: 1656 }, rapid: { games: 90, rating: 1804 }, bullet: { games: 0, rating: 1500 }, correspondence: { games: 2, rating: 1600 }, puzzle: { games: 9, rating: 1900 } } }
const history = [
  { name: 'Blitz', points: [[2026, 8, 1, 1600], [2026, 9, 3, 1656]] },
  { name: 'rapid', points: [[2026, 10, 1, 1780], [2026, 11, 9, 1790], [2026, 11, 10, 1804]] },
]
const game = (endedAt: number, rating: number): MyGame => ({
  key: `k${endedAt}`,
  source: 'lichess',
  pgn: '[TimeControl "600+0"]\n[WhiteRatingDiff "+0"]\n\n1. e4 e5 1-0',
  white: { name: 'me', rating },
  black: { name: 'them', rating: 1800 },
  color: 'white',
  result: 'win',
  time: '10 min',
  moves: 1,
  endedAt,
})

describe('readRatings', () => {
  it('keeps the speeds you have played, with the months from 0', () => {
    const { speeds } = readRatings('me', account, history, 5)
    expect(Object.keys(speeds)).toEqual(['blitz', 'rapid', 'daily'])
    expect(speeds.blitz).toEqual({ rating: 1656, games: 40, points: [{ at: at(8, 1), rating: 1600 }, { at: at(9, 3), rating: 1656 }] })
  })

  it('has the ratings when there is no history, and nothing from an answer it cannot read', () => {
    expect(readRatings('me', account, null).speeds.rapid).toMatchObject({ rating: 1804, points: [] })
    expect(readRatings('me', null, 'no').speeds).toEqual({})
    expect([readRatings('me', account, null).wins, readRatings('me', null, null).wins]).toEqual([70, undefined])
  })
})

describe('withLichess', () => {
  const games = [game(at(11, 10, 18), 1804), game(at(11, 9, 9), 1790)]

  it('adds the speeds none of your games are in, most played first', () => {
    const perfs = withLichess(perfsFor(games, 'lichess'), readRatings('me', account, history, at(11, 11)))
    expect(perfs.map((p) => [p.label, p.rating, p.games.length, p.total])).toEqual([
      ['Rapid', 1804, 2, 90],
      ['Blitz', 1656, 0, 40],
      ['Daily', 1600, 0, 2],
    ])
  })

  it('takes the days before your oldest game from Lichess, and each game after it', () => {
    const [rapid] = withLichess(perfsFor(games, 'lichess'), readRatings('me', account, history, at(11, 11)))
    expect(rapid.points.map((p) => p.rating)).toEqual([1780, 1790, 1804])
  })

  it('believes a game finished since, and your games alone when Lichess has not answered', () => {
    const mine = perfsFor([game(at(11, 12), 1811), ...games], 'lichess')
    expect(withLichess(mine, readRatings('me', account, history, at(11, 11)))[0].rating).toBe(1811)
    expect(withLichess(mine, null)).toBe(mine)
  })
})

describe('readTotals', () => {
  const answer = {
    stat: {
      count: { all: 409, win: 210, draw: 12, loss: 187, opAvg: 1682.4 },
      highest: { int: 1712, at: '2026-12-09T10:00:00Z' },
      lowest: { int: 1561, at: '2026-12-08T10:00:00Z' },
      bestWins: { results: [{ opRating: 1901, opId: { name: 'strong' }, at: '2026-12-09T09:00:00Z' }] },
      resultStreak: { win: { max: { v: 9 } }, loss: { max: { v: 6 } } },
    },
  }

  it('reads every game played at a speed', () => {
    expect(readTotals(answer)).toMatchObject({ results: { games: 409, won: 210, drawn: 12, lost: 187 }, highest: { rating: 1712 }, bestWin: { name: 'strong', rating: 1901 }, winStreak: 9, lossStreak: 6, opponent: 1682 })
    expect(readTotals({ stat: { count: { all: 0 } } })).toBeNull()
    expect(readTotals(null)).toBeNull()
  })

  it('takes the place of the latest games, with the graph\'s own low kept', () => {
    const stats = withTotals(perfStats({ id: 'lichess:rapid', source: 'lichess', label: 'Rapid', games: [game(at(11, 9), 1700)], rating: 1700, points: [{ at: at(11, 7), rating: 1324 }, { at: at(11, 9), rating: 1700 }] }), readTotals(answer))
    expect(stats.results.all.games).toBe(409)
    expect(stats.results.white.games).toBe(1)
    expect([stats.highest?.rating, stats.lowest?.rating]).toEqual([1712, 1324])
    expect([stats.opponents.all, stats.opponents.win]).toEqual([1682, 1800])
  })
})
