import { describe, expect, it } from 'vitest'
import { ALL, chosen, filterGames, narrowed, since } from './gameFilters'
import type { MyGame } from './myGames'

const NOW = new Date(2026, 11, 16, 12) // a Wednesday
const game = (over: Partial<MyGame>): MyGame => ({ key: 'k', source: 'lichess', pgn: '', white: { name: 'me' }, black: { name: 'José_K' }, color: 'white', result: 'win', time: '3 | 2', moves: 20, endedAt: NOW.getTime(), opening: 'Sicilian Defense: Najdorf Variation', ...over })
const find = (games: MyGame[], f = {}, search = '') => filterGames(games, { ...ALL, ...f }, search, { done: {} as never }, NOW).length

describe('filterGames', () => {
  it('searches the other player and the opening, whatever the accents', () => {
    const g = [game({})]
    expect([find(g, {}, 'jose'), find(g, {}, 'najdorf sic'), find(g, {}, 'me'), find(g, {}, 'jose sicilian'), find(g, {}, '  ')]).toEqual([1, 1, 0, 0, 1])
  })
  it('narrows by each, together', () => {
    const games = [game({ key: 'done' }), game({ result: 'loss' }), game({ source: 'added', time: '90+30' }), game({ endedAt: new Date(2026, 11, 13, 23).getTime() })]
    expect(find(games, { result: 'win' })).toBe(3)
    expect(find(games, { review: 'done' })).toBe(1)
    expect(find(games, { review: 'to' })).toBe(3)
    expect(find(games, { speed: 'classical' })).toBe(1)
    expect(find(games, { source: 'added' })).toBe(1)
    expect(find(games, { when: 'week' })).toBe(3)
    expect(find(games, { when: 'month', result: 'loss' })).toBe(1)
  })
  it('starts the week on Monday', () => {
    expect(new Date(since('week', NOW)).getDate()).toBe(14)
    expect(new Date(since('week', new Date(2026, 10, 1))).toDateString()).toBe('Mon Oct 26 2026')
  })
  it('names the ones that are on', () => {
    expect(narrowed(ALL)).toBe(false)
    expect(chosen({ ...ALL, result: 'win', source: 'lichess' })).toEqual([['result', 'Wins'], ['source', 'Online']])
  })
})
