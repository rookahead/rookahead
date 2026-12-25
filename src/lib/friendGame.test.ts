import { describe, expect, it } from 'vitest'
import { loadAdded, removeAdded } from './addedGames'
import { asOnline, clockOf, endsWith, friendEndText, friendPgn, isFriendGame, isOlder, loneSides, readGame, saveFriendGame } from './friendGame'
import { friendGameId, routeFor } from './router'
import { titleFor } from './pageMeta'

const data = new Map<string, string>()
globalThis.localStorage ??= {
  getItem: (k: string) => data.get(k) ?? null,
  setItem: (k: string, v: string) => void data.set(k, String(v)),
  removeItem: (k: string) => void data.delete(k),
  clear: () => data.clear(),
  key: (i: number) => [...data.keys()][i] ?? null,
  get length() {
    return data.size
  },
} as Storage

const ID = 'abcdefghij234567'
const raw = {
  id: ID, status: 'mate', host: 'mira', hostAvatar: null, invited: null, picked: 'random', white: { name: 'mira', avatar: null }, black: { name: 'Guest', avatar: null },
  initial: 300000, increment: 3000, moves: 'f2f3 e7e5 g2g4 d8h4', clocks: [300000, 300000, 293250, 299000], wtime: 293250, btime: 299000, spent: 1200, winner: 'black', draw: null, rematch: null, next: null, started: Date.UTC(2026, 11, 25, 12),
}
const game = (over: Partial<Record<string, unknown>> = {}) => readGame({ ...raw, ...over }, 10_000)!

describe('a friend’s game as the database sends it', () => {
  it('is read, its clock counted from this device’s time', () => {
    const g = game()
    expect(g.moves).toHaveLength(4)
    expect(g.at).toBe(8800)
    expect(clockOf(g)).toBe('5+3')
    expect(g.you).toBeNull()
    expect(game({ moves: '' }).moves).toEqual([])
  })

  it('is nothing when it isn’t one', () => {
    for (const bad of [null, 'x', {}, { id: 1, status: 'mate' }]) expect(readGame(bad)).toBeNull()
  })

  it('reaches the page as an online game, with who has no account', () => {
    const o = asOnline(game({ status: 'started', winner: null }))
    expect(o).toMatchObject({ rated: false, initial: 300000, increment: 3000, white: { name: 'mira', guest: false }, black: { guest: true }, state: { status: 'started', wtime: 293250 } })
  })

  it('isn’t taken back in time by a late word', () => {
    const now = game()
    expect(isOlder(game({ moves: 'f2f3', status: 'started' }), now)).toBe(true)
    expect(isOlder(game({ status: 'started' }), now)).toBe(true)
    expect(isOlder(game({ rematch: 'white' }), now)).toBe(false)
    expect(isOlder(game(), game({ next: 'x' }))).toBe(true)
    expect(isOlder(game(), null)).toBe(false)
  })
})

describe('what a move says about the game', () => {
  it('knows a move that ends it', () => {
    expect(endsWith(raw.moves.split(' '))).toBe('mate')
    expect(endsWith(['e2e4'])).toBeNull()
    expect(endsWith('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8'.split(' '))).toBe('draw')
  })

  it('knows who has only a king', () => {
    expect(loneSides('8/8/4k3/8/8/3QK3/8/8 w - - 0 1')).toBe('black')
    expect(loneSides('8/8/4k1p1/8/8/4K3/8/8 w - - 0 1')).toBe('white')
    expect(loneSides('8/8/4k3/8/8/4K3/8/8 w - - 0 1')).toBe('both')
    expect(loneSides('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toBe('')
  })
})

describe('a finished one', () => {
  const end = (over: object, you: 'white' | 'black' = 'white') => friendEndText({ ...asOnline(game(over)).state }, you)
  it('says how it ended', () => {
    expect(end({})).toBe('You lost by checkmate')
    expect(end({}, 'black')).toBe('You won by checkmate')
    expect(end({ status: 'draw', winner: null, moves: 'e2e4 e7e5' })).toBe('Draw by agreement')
    expect(end({ status: 'draw', winner: null, moves: 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8' })).toBe('Draw by threefold repetition')
    expect(end({ status: 'outoftime', winner: null })).toBe('Draw by insufficient material')
    expect(end({ status: 'outoftime' })).toBe('You lost on time')
  })

  it('has a PGN with you as You, and the clocks', () => {
    const pgn = friendPgn(game(), 'white')
    for (const part of ['[White "You"]', '[Black "Guest"]', '[Result "0-1"]', '[TimeControl "300+3"]', '[Termination "Guest won by checkmate"]', '[%clk 0:04:53']) expect(pgn).toContain(part)
    expect(friendPgn(game({ status: 'draw', winner: null, moves: 'e2e4 e7e5' }), 'black')).toContain('[Termination "Game drawn by agreement"]')
  })

  it('goes in My games once, and stays out when you’ve removed it', () => {
    const key = saveFriendGame(game(), 'black')
    expect(key).toMatch(/^pgn:/)
    expect(saveFriendGame(game(), 'black')).toBe(key)
    const kept = loadAdded()
    expect(kept).toHaveLength(1)
    expect(kept[0]).toMatchObject({ id: `friend-${ID}`, color: 'black', opponent: 'mira', result: 'win', time: '5+3' })
    expect(isFriendGame(kept[0].id)).toBe(true)
    removeAdded(kept[0].id)
    saveFriendGame(game(), 'black')
    expect(loadAdded()).toHaveLength(0)
  })

  it('isn’t kept when it was called off', () => {
    expect(saveFriendGame(game({ id: 'a'.repeat(16), status: 'aborted', winner: null }), 'white')).toBeNull()
  })
})

describe('its address', () => {
  it('is a game’s only with a whole code', () => {
    expect(friendGameId(`/game/${ID}`)).toBe(ID)
    expect(routeFor(`/game/${ID}/`)).toBe('game')
    for (const p of ['/game', '/game/abc', `/game/${ID}x`, `/game/${ID.toUpperCase()}`]) expect(friendGameId(p)).toBeNull()
    expect(titleFor(`/game/${ID}`)).toBe('Play a friend · Rookahead')
  })
})
