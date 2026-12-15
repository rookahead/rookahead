import { describe, expect, it } from 'vitest'
import { readPlayers } from './players'

describe('readPlayers', () => {
  it('reads the list', () => {
    const got = readPlayers({ left: 46, players: [{ username: 'rook_lift', avatar_url: null, lichess: 'lift', joined: '2026-11-04T10:00:00Z', puzzles: 1612.4, active: 'today', badges: [{ kind: 'founder', no: 7 }] }, {}, null] })
    expect(got).toEqual({
      left: 46,
      players: [{ username: 'rook_lift', avatarUrl: null, lichess: 'lift', rating: { icon: 'puzzles', value: 1612 }, joined: Date.parse('2026-11-04T10:00:00Z'), active: 'today', badges: [{ kind: 'founder', no: 7 }] }],
    })
  })

  it('has no rating before the first puzzle, and says nothing of long ago', () => {
    expect(readPlayers({ left: -3, players: [{ username: 'new_one', puzzles: null, active: 'someday' }] })).toMatchObject({ left: 0, players: [{ rating: null, active: null, badges: [] }] })
    expect(readPlayers(null)).toBeNull()
  })
})
