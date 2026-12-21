import { Chess } from 'chess.js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadHelp, moveWords, readPeople, toAsk } from './help'
import { COACH_MOVES, VERDICT_MOVES } from './helpMoves'
import { NOTATION } from './spoken'

describe('the moves asked about', () => {
  it('are real, each on its own board, just played', () => {
    for (const m of [...COACH_MOVES, ...VERDICT_MOVES]) {
      const board = new Chess(m.fen)
      const mover = board.turn() === 'w' ? 'b' : 'w'
      expect(m.id).toMatch(/^\d{4}-\d{1,3}$/)
      expect(board.get(m.uci.slice(2, 4) as 'a1')?.color, m.id).toBe(mover)
      expect(board.get(m.uci.slice(0, 2) as 'a1'), m.id).toBeUndefined()
    }
  })

  it('are asked once each', () => {
    for (const list of [COACH_MOVES, VERDICT_MOVES]) expect(new Set(list.map((m) => m.id)).size).toBe(list.length)
  })

  it('have the coach talking without notation', () => {
    for (const m of COACH_MOVES) expect(m.says).not.toMatch(NOTATION)
  })
})

describe('moveWords', () => {
  it('says a move', () => {
    expect(moveWords('Ne2')).toBe('Knight to e2')
    expect(moveWords('Rxe5')).toBe('Rook takes e5')
    expect(moveWords('Nbd7')).toBe('Knight to d7')
    expect(moveWords('R1xe5+')).toBe('Rook takes e5')
    expect(moveWords('exd5')).toBe('Pawn takes d5')
    expect(moveWords('g6')).toBe('Pawn to g6')
    expect(moveWords('O-O-O')).toBe('Castles')
  })
})

describe('what is kept on the device', () => {
  const kept = new Map<string, string>()
  beforeEach(() => {
    kept.clear()
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('starts empty, and after anything unreadable', () => {
    for (const bad of [null, '{', '7', '{"done":3}']) {
      if (bad) kept.set('rookahead.help', bad)
      expect(loadHelp()).toEqual({ closed: false, seen: '', done: [] })
    }
  })

  it('leaves out what was answered, for that question only', () => {
    kept.set('rookahead.help', JSON.stringify({ done: ['coach 1111-2'] }))
    const moves = [{ id: '1111-2' }, { id: '1111-4' }, { id: '2222-6' }]
    expect(toAsk('coach', moves).map((m) => m.id).sort()).toEqual(['1111-4', '2222-6'])
    expect(toAsk('verdict', moves)).toHaveLength(3)
  })
})

describe('readPeople', () => {
  it('reads who is named', () => {
    expect(
      readPeople({
        made: [{ username: 'a', avatar_url: null, what: 'Got a verdict fixed', day: '2026-12-20' }, { username: 'b' }, null],
        first: [{ username: 'c', no: 1 }, { username: 'd' }],
      }),
    ).toEqual({ made: [{ username: 'a', avatarUrl: null, what: 'Got a verdict fixed', day: '2026-12-20' }], first: [{ username: 'c', no: 1 }] })
    for (const raw of [null, undefined, 3, {}, { made: 'x' }]) expect(readPeople(raw)).toEqual({ made: [], first: [] })
  })
})
