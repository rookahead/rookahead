import { describe, expect, it } from 'vitest'
import { readPlayers } from './players'

describe('readPlayers', () => {
  it('reads the list', () => {
    const got = readPlayers({ players: [{ username: 'rook_lift', avatar_url: null, lichess: 'lift', joined: '2026-11-04T10:00:00Z', active: 'today', badges: [{ kind: 'founder', no: 7 }], xp: { total: 1280, week: 360, month: 900 }, hidden: true }, {}, null] })
    expect(got).toEqual([
      { username: 'rook_lift', avatarUrl: null, lichess: 'lift', joined: Date.parse('2026-11-04T10:00:00Z'), active: 'today', badges: [{ kind: 'founder', no: 7 }], xp: { total: 1280, week: 360, month: 900 }, hidden: true },
    ])
  })

  it('has no XP where none is sent, and says nothing of long ago', () => {
    expect(readPlayers({ players: [{ username: 'new_one', active: 'someday', xp: { week: -5, month: 'x' } }] })).toMatchObject([{ active: null, badges: [], xp: { total: 0, week: 0, month: 0 }, hidden: false }])
    expect(readPlayers(null)).toBeNull()
  })
})
