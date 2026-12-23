import { describe, expect, it } from 'vitest'
import { clocksNow, endWords, follow, NO_GAME } from './watchGame'

const players = { white: { user: { name: 'anna', id: 'anna' }, rating: 1500 }, black: { aiLevel: 3 } }
const start = follow(NO_GAME, { id: 'x', speed: 'rapid', rated: true, players }, 0)
const line = [
  { fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', wc: 600, bc: 600 },
  { fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', lm: 'e2e4', wc: 600, bc: 600 },
  { fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', lm: 'e7e5', wc: 600, bc: 598 },
]
const after = (n: number) => line.slice(0, n).reduce((g, l) => follow(g, l, 1000), start)

describe('watching a game', () => {
  it('knows who plays', () => {
    expect(start.players).toEqual({ white: { name: 'anna', title: null, rating: 1500 }, black: { name: 'Stockfish level 3', title: null, rating: null } })
    expect(start).toMatchObject({ speed: 'rapid', rated: true, end: null })
  })
  it('follows the moves', () => {
    expect(after(3)).toMatchObject({ moves: 2, san: 'e5', lastMove: ['e7', 'e5'], clock: { white: 600, black: 598 } })
  })
  it('keeps every move, and starts again when the game is sent again', () => {
    expect(after(3)).toMatchObject({ start: line[0].fen, line: ['e2e4', 'e7e5'] })
    expect(follow(after(3), line[0], 2000)).toMatchObject({ moves: 0, line: [] })
  })
  it('runs the clock of the side to move, once both have moved', () => {
    expect(clocksNow(after(2), 6000)).toEqual({ white: 600, black: 600 })
    expect(clocksNow(after(3), 6000)).toEqual({ white: 595, black: 598 })
  })
  it('says how it ended, and stops the clocks', () => {
    const won = follow(after(3), { players, fen: line[2].fen, status: { id: 30, name: 'mate' }, winner: 'white' }, 2000)
    expect(endWords(won)).toEqual({ title: 'anna won', detail: 'by checkmate' })
    expect(clocksNow(won, 9000)).toEqual({ white: 600, black: 598 })
    expect(endWords(follow(after(3), { players, status: { name: 'draw' } }, 2000))).toEqual({ title: 'Draw', detail: '' })
    expect(endWords(follow(after(3), { players, status: { name: 'stalemate' } }, 2000))).toEqual({ title: 'Draw', detail: 'by stalemate' })
  })
})
