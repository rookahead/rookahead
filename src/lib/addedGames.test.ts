import { describe, expect, it } from 'vitest'
import { ADDED_LIMIT, buildAdded, clockIn, clockName, dayIn, dayValue, loadAdded, mergeAdded, nameIn, parseAdded, playedOn, ratingIn, removeAdded, resultFor, saveAdded, winnerOf, type AddedGame, type Details } from './addedGames'
import { myGames } from './myGames'
import { gameKey } from './reviewCache'
import { guessSide, mainline, treeFromPgn } from './tree'

const NOW = new Date(2026, 11, 14, 21).getTime()
const PGN = `[Event "City Open"]
[Date "2026.12.12"]
[White "R. Sharma"]
[Black "knight_rider"]
[Result "0-1"]
[WhiteElo "1790"]
[TimeControl "5400+30"]
[Termination "knight_rider won by resignation"]

1. e4 {[%clk 1:30:00]} e5 2. Nf3 (2. Nc3 Nf6) Nc6 3. Bb5 a6 0-1`

function store(): Storage {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } as unknown as Storage
}
const details = (over: Partial<Details> = {}): Details => ({ color: 'black', opponent: 'R. Sharma', rating: '1790', result: 'win', day: '2026-12-12', clock: '5400+30', ...over })
const build = (pgn = PGN, over: Partial<Details> = {}, was?: AddedGame, now = NOW) => {
  const { tree, headers } = treeFromPgn(pgn)
  return buildAdded(tree, headers, details(over), 'Ruy Lopez', was, now)
}

describe('what a pasted game says about itself', () => {
  const { tree, headers } = treeFromPgn(PGN)
  it('fills in the details', () => {
    expect(guessSide(PGN, ['', 'Knight_Rider'])).toBe('black')
    expect(nameIn(headers, 'white')).toBe('R. Sharma')
    expect(ratingIn(headers, 'white')).toBe('1790')
    expect(ratingIn(headers, 'black')).toBe('')
    expect(winnerOf(headers, tree)).toBe('black')
    expect(dayIn(headers, NOW)).toBe('2026-12-12')
    expect(clockIn(headers)).toBe('5400+30')
  })
  it('has the result of a mate nobody wrote down', () => {
    const mate = treeFromPgn('1. f3 e5 2. g4 Qh4#')
    expect(winnerOf({}, mate.tree)).toBe('black')
    expect(resultFor('black', 'white')).toBe('loss')
    expect(winnerOf({}, treeFromPgn('1. e4 e5').tree)).toBeNull()
  })
  it('reads the clocks PGNs have', () => {
    const clock = (TimeControl?: string) => clockName(clockIn(TimeControl === undefined ? {} : { TimeControl }))
    expect([clock('600'), clock('40/5400+30:1800+30'), clock('1/86400'), clock('-'), clock('?'), clock()]).toEqual(['10 min', '90+30', 'Untimed', 'Untimed', 'Untimed', 'Untimed'])
  })
  it('takes today for a day it can’t use', () => {
    for (const Date of ['2026.??.??', '2026.02.31', '2027.01.01', '']) expect(dayIn({ Date }, NOW)).toBe('2026-12-14')
    expect(playedOn('2026-12-14', NOW)).toBe(NOW)
    expect(playedOn('2026-12-15', NOW)).toBeNull()
    expect(playedOn('', NOW)).toBeNull()
  })
})

describe('buildAdded', () => {
  it('keeps the moves and clocks under what you said', () => {
    const g = build()
    const read = treeFromPgn(g.pgn)
    expect(read.headers).toMatchObject({ White: 'R. Sharma', Black: 'knight_rider', Result: '0-1', WhiteElo: '1790', Event: 'City Open', Termination: 'knight_rider won by resignation' })
    expect(mainline(read.tree)).toHaveLength(7)
    expect(mainline(read.tree)[1].clock).toBe(5400)
    expect(g).toMatchObject({ color: 'black', result: 'win', rating: 1790, time: '90+30' })
    expect(dayValue(g.playedAt)).toBe('2026-12-12')
  })
  it('files its review where Analysis will', () => {
    for (const pgn of [PGN, PGN.replace('[Date', '[Site "https://lichess.org/abcdefgh"]\n[Date'), '1. e4 e5']) {
      const g = build(pgn)
      const { headers, tree } = treeFromPgn(g.pgn)
      expect(gameKey(headers, mainline(tree))).toBe(g.key)
    }
  })
  it('changes the result, and what was said of the old one goes', () => {
    const { headers } = treeFromPgn(build(PGN, { result: 'draw', rating: '', opponent: 'A "B" [C]' }).pgn)
    expect(headers).toMatchObject({ Result: '1/2-1/2', White: 'A B C' })
    expect(headers.Termination).toBeUndefined()
    expect(headers.WhiteElo).toBeUndefined()
  })
  it('edits in place', () => {
    const was = build()
    const { tree, headers } = treeFromPgn(was.pgn)
    const now = buildAdded(tree, headers, details({ opponent: 'Rohan' }), undefined, was, NOW + 1)
    expect(now).toMatchObject({ id: was.id, key: was.key, playedAt: was.playedAt, opponent: 'Rohan' })
  })
})

describe('the store', () => {
  it('adds, changes and removes', () => {
    const s = store()
    const g = build()
    expect(saveAdded(g, s)).toBeNull()
    saveAdded({ ...g, opponent: 'Rohan', at: NOW + 1 }, s)
    expect(loadAdded(s).map((x) => x.opponent)).toEqual(['Rohan'])
    removeAdded(g.id, s)
    expect(loadAdded(s)).toEqual([])
  })
  it('says when it’s full, and can still change one', () => {
    const s = store()
    const g = build()
    s.setItem('rookahead.added.v1', JSON.stringify(Array.from({ length: ADDED_LIMIT }, (_, i) => ({ ...g, id: `g${i}` }))))
    expect(saveAdded(g, s)).toMatch(/500/)
    expect(saveAdded({ ...g, id: 'g3' }, s)).toBeNull()
  })
  it('merges two devices: the later change of each, and a removed one stays removed', () => {
    const g = build()
    const gone = { id: g.id, at: NOW + 5, removed: true as const }
    const other = { ...g, id: 'other' }
    expect(mergeAdded([gone], [g, other]).filter((e) => !('removed' in e))).toEqual([other])
    expect(mergeAdded([g], [gone])).toEqual([gone])
    expect(mergeAdded([{ ...g, opponent: 'New', at: NOW + 9 }], [g])).toMatchObject([{ opponent: 'New' }])
    expect(parseAdded([null, 4, { id: 'x' }, g])).toEqual([g])
  })
  it('lists them with the rest, once: an imported copy wins', () => {
    const g = build(PGN.replace('[Date', '[Site "https://lichess.org/abcdefgh"]\n[Date'))
    const users = { chesscom: '', lichess: 'knight_rider' }
    expect(myGames(users, {}, [], [g])).toMatchObject([{ source: 'added', id: g.id, black: { name: 'You' }, white: { name: 'R. Sharma', rating: 1790 }, result: 'win' }])
    const imported = { url: g.key, pgn: g.pgn, timeControl: '5400+30', endTime: 1, white: { username: 'R. Sharma' }, black: { username: 'knight_rider' } }
    expect(myGames(users, { lichess: { user: 'knight_rider', at: 1, games: [imported as never] } }, [], [g]).map((x) => x.source)).toEqual(['lichess'])
  })
})
