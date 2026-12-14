import { describe, expect, it } from 'vitest'
import { puzzlePoints } from '../components/PuzzleStats'
import { theirPlayed } from './myGames'
import { readPlayer } from './playerPage'
import type { PlayedGame } from './games'

const now = new Date(2026, 11, 14, 18)
const game = { id: 'g1', pgn: '[White "You"]\n[Black "Cassie Level 4"]\n[Result "1-0"]\n\n1. e4 e5 1-0', color: 'white', result: 'win', level: 4, endedAt: now.getTime(), clock: '600+0', reason: 'resign', takebacks: 0 }

describe('readPlayer', () => {
  it('is nobody without a username', () => {
    expect(readPlayer(null)).toBeNull()
    expect(readPlayer({ games: [] })).toBeNull()
  })

  it('makes do with an account that has nothing yet', () => {
    expect(readPlayer({ username: 'rook_lift', joined: '2026-11-04T10:00:00Z', games: null, reviews: null, puzzles: null, friends: null })).toMatchObject({ lichess: null, isPublic: false, played: [], reviews: {}, puzzles: null, friends: [] })
  })

  it('leaves out games that are not whole', () => {
    expect(readPlayer({ username: 'rook_lift', games: [game, { id: 'g2' }, null, 7] })!.played).toEqual([game])
  })

  it('reads their puzzles, and a friend’s rating', () => {
    const p = readPlayer({ username: 'rook_lift', puzzles: { rating: 1730.4, played: 9, solved: 7, history: [{ line: '', won: true, at: now.getTime(), kind: 'rated', rating: 1730.4 }] }, friends: [{ username: 'tempo_tim', avatar_url: null, lichess: 'tim', puzzles: 1612.3 }, { username: 'new_one', avatar_url: null, lichess: null, puzzles: null }, {}] })!
    expect(p.puzzles).toMatchObject({ rating: 1730.4, played: 9, solved: 7 })
    expect(puzzlePoints(p.puzzles!)).toEqual([{ at: now.getTime(), rating: 1730 }])
    expect(p.friends.map((f) => f.rating)).toEqual([{ icon: 'puzzles', value: 1612 }, null])
  })
})

it('names the player in their own games, not "You"', () => {
  const g = theirPlayed(game as unknown as PlayedGame, 'rook_lift')
  expect(g.pgn).toContain('[White "rook_lift"]')
  expect([g.white.name, g.black.name]).toEqual(['rook_lift', 'Cassie'])
})
