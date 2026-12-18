import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { keepLichess } from './lichessAuth'
import { endParts, firstMoveMs, incomingFrom, onlineHeaders, seek, speedOf, usageTag, type OnlineGame } from './lichessPlay'

const base = { id: 'abcd1234', direction: 'in', challenger: { name: 'Friend' }, rated: true, variant: { key: 'standard' } }

describe('incomingFrom', () => {
  it('reads a rapid challenge as one Rookahead can play', () => {
    expect(incomingFrom({ ...base, speed: 'rapid', timeControl: { type: 'clock', limit: 600, increment: 5 } })).toEqual({
      id: 'abcd1234',
      from: 'Friend',
      rematchOf: null,
      clock: '10+5',
      rated: true,
      playable: true,
    })
  })

  it('can play a blitz challenge too', () => {
    expect(incomingFrom({ ...base, speed: 'blitz', timeControl: { type: 'clock', limit: 180, increment: 2 } })).toMatchObject({ clock: '3+2', playable: true })
  })

  it('marks bullet, variants and days-a-move games as not playable here', () => {
    expect(incomingFrom({ ...base, speed: 'bullet', timeControl: { type: 'clock', limit: 60, increment: 0 } }).playable).toBe(false)
    expect(incomingFrom({ ...base, speed: 'rapid', variant: { key: 'chess960' }, timeControl: { type: 'clock', limit: 600, increment: 0 } }).playable).toBe(false)
    expect(incomingFrom({ ...base, speed: 'correspondence', timeControl: { type: 'correspondence', daysPerTurn: 3 } })).toMatchObject({ clock: null, playable: false })
  })

  it('keeps a rematch apart', () => {
    expect(incomingFrom({ ...base, rematchOf: 'game0001', speed: 'rapid' }).rematchOf).toBe('game0001')
  })
})

describe('speedOf', () => {
  it('splits the speeds as Lichess does, with their time for the first move', () => {
    const at = (minutes: number, increment: number) => [speedOf(minutes * 60_000, increment * 1000), firstMoveMs(minutes * 60_000, increment * 1000)]
    expect(at(3, 0)).toEqual(['blitz', 25000])
    expect(at(5, 3)).toEqual(['blitz', 25000])
    expect(at(10, 0)).toEqual(['rapid', 30000])
    expect(at(15, 10)).toEqual(['rapid', 30000])
    expect(at(30, 0)).toEqual(['classical', 35000])
  })
})

describe('endParts', () => {
  it('splits how a game ended into its two lines', () => {
    expect(endParts('You won by resignation')).toEqual(['You won', 'by resignation'])
    expect(endParts('You lost on time')).toEqual(['You lost', 'on time'])
    expect(endParts('You won (fair-play)')).toEqual(['You won', '(fair-play)'])
    expect(endParts('Draw')).toEqual(['Draw', ''])
    expect(endParts('Game aborted')).toEqual(['Game aborted', ''])
  })
})

describe('onlineHeaders', () => {
  const state = { moves: ['e2e4'], wtime: 0, btime: 0, at: 0, status: 'resign', winner: 'black' as const, drawOffer: null }
  const game: OnlineGame = {
    id: 'abcd1234',
    white: { name: 'Mira', rating: 1811, title: null },
    black: { name: 'Anon', rating: null, title: null },
    rated: true,
    initial: 600_000,
    increment: 5000,
    createdAt: Date.UTC(2026, 10, 29, 12),
    state,
  }

  it('reads as Lichess’s export does', () => {
    expect(onlineHeaders(game, state)).toEqual({
      Event: 'Rated rapid game',
      Site: 'https://lichess.org/abcd1234',
      Date: '2026.11.29',
      White: 'Mira',
      Black: 'Anon',
      Result: '0-1',
      TimeControl: '600+5',
      WhiteElo: '1811',
      Termination: 'Normal',
    })
  })

  it('gives a draw, a lost clock and a game called off their own', () => {
    expect(onlineHeaders(game, { ...state, status: 'draw', winner: null })).toMatchObject({ Result: '1/2-1/2', Termination: 'Normal' })
    expect(onlineHeaders(game, { ...state, status: 'outoftime' })).toMatchObject({ Result: '0-1', Termination: 'Time forfeit' })
    expect(onlineHeaders(game, { ...state, status: 'aborted', winner: null })).toMatchObject({ Result: '*', Termination: 'Abandoned' })
  })
})

describe('a search, with your other device on the same connection', () => {
  const line = (o: object) => new TextEncoder().encode(JSON.stringify(o) + '\n')
  const opens: ReadableStreamDefaultController<Uint8Array>[] = []
  let seeking: ReadableStreamDefaultController<Uint8Array>
  beforeEach(() => {
    vi.useFakeTimers()
    opens.length = 0
    keepLichess({ username: 'Rookie', token: 'shared', scopes: ['board:play'] })
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      const body = new ReadableStream<Uint8Array>({
        start(c) {
          if (url.endsWith('/stream/event')) opens.push(c)
          else seeking = c
          init.signal?.addEventListener('abort', () => {
            try {
              c.error(new DOMException('', 'AbortError'))
            } catch {
              // Closed already.
            }
          })
        },
      })
      return new Response(body, { status: 200 })
    })
  })
  afterEach(() => {
    keepLichess(null)
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('takes the stream back when the other device opens one, and still gets its game', async () => {
    const found = seek('10+0', true, new AbortController().signal)
    await vi.advanceTimersByTimeAsync(5000)
    expect(opens).toHaveLength(1)
    opens[0].close()
    await vi.advanceTimersByTimeAsync(600)
    expect(opens).toHaveLength(2)
    // Paired in that very moment: the new stream tells of the game as it opens.
    seeking.close()
    opens[1].enqueue(line({ type: 'gameStart', game: { gameId: 'game0001', color: 'black', compat: { board: true } } }))
    await vi.advanceTimersByTimeAsync(100)
    expect(await found).toEqual({ id: 'game0001', color: 'black' })
  })
})

describe('usageTag', () => {
  const ended = (status: string, winner: 'white' | 'black' | null) => ({ moves: [], wtime: 0, btime: 0, at: 0, status, winner, drawOffer: null })

  it('says whether it was rated and how it went for you', () => {
    expect(usageTag(ended('mate', 'white'), 'white', true)).toBe('rated-win')
    expect(usageTag(ended('resign', 'white'), 'black', false)).toBe('casual-loss')
    expect(usageTag(ended('stalemate', null), 'black', true)).toBe('rated-draw')
  })

  it('leaves out games that were called off', () => {
    expect(usageTag(ended('aborted', null), 'white', true)).toBeNull()
    expect(usageTag(ended('noStart', 'white'), 'white', true)).toBeNull()
  })
})
