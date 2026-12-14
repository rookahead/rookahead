import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchGamesSince, isChesscomUrl } from './chesscom'
import { gameKey } from './reviewCache'
import { mainline, treeFromPgn } from './tree'

describe('isChesscomUrl', () => {
  it('accepts Chess.com game links', () => {
    expect(isChesscomUrl('https://www.chess.com/game/live/123')).toBe(true)
    expect(isChesscomUrl('https://chess.com/game/daily/9')).toBe(true)
  })

  it('rejects look-alike hosts (share links can carry any URL)', () => {
    expect(isChesscomUrl('https://evil.example/chess.com')).toBe(false)
    expect(isChesscomUrl('https://chess.com.evil.example/game')).toBe(false)
    expect(isChesscomUrl('https://notchess.com/game')).toBe(false)
    expect(isChesscomUrl('not a url')).toBe(false)
  })
})

describe('fetchGamesSince', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('reads each month from the one `since` is in to now’s, skipping one with no games', async () => {
    const fetch = vi.fn(async (url: string) => (url.endsWith('/2026/11') ? new Response('', { status: 404 }) : Response.json({ games: [] })))
    vi.stubGlobal('fetch', fetch)
    await fetchGamesSince('Bijoy_V9', Date.UTC(2026, 9, 28), Date.UTC(2026, 10, 2))
    expect(fetch.mock.calls.map((c) => c[0])).toEqual(['https://api.chess.com/pub/player/bijoy_v9/games/2026/11', 'https://api.chess.com/pub/player/bijoy_v9/games/2026/10'])
  })

  it('gives a game’s moves the link the list has, so its review is saved under the one it’s looked up by', async () => {
    const url = 'https://www.chess.com/game/live/189581891490'
    const link = 'https://www.chess.com/game/live/0c495c21-f773-11f1-a000-30a4d401000f'
    const player = { username: 'x', rating: 1200, result: 'win' }
    const game = { url, pgn: `[Event "Live Chess"]\n[Link "${link}"]\n\n1. e4 e5 1-0`, rules: 'chess', time_class: 'rapid', time_control: '600', end_time: 1, rated: true, white: player, black: player }
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ games: [game] })))
    const [got] = await fetchGamesSince('x', Date.now())
    const { tree, headers } = treeFromPgn(got.pgn)
    expect(gameKey(headers, mainline(tree))).toBe(url)
    expect(got.link).toBe(link)
  })

  it('passes other errors on', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })))
    await expect(fetchGamesSince('x', Date.now())).rejects.toThrow('503')
  })
})
