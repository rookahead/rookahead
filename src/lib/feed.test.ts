import { describe, expect, it } from 'vitest'
import type { MoveClass } from './classify'
import { readFacts, readPosts } from './feed'
import { medalsOf, bigMove, headline, markOf, movesIn, positionsOf, spanOf, shortOpening, tilesOf, titleOf } from './feedGame'
import { clipAround, clipAt, clipTo, firstPart, forFeed, gameThing, hashed, kindOf, momentsFrom, readyThing, sharing, thingsFrom, type Ready, type Yours } from './feedThings'
import type { PlayedGame } from './games'
import type { LegendaryEntry } from '../hooks/useLegendaryMoves'
import { freshCoin } from './coins'
import { hundredOf, legendaryMilestone, mondayOf, placeMilestone, quipOf, ratingMilestones, reachedOf, saidOf, streakMilestone, winsMilestone, type Milestone } from './milestones'
import type { MyGame } from './myGames'
import type { Perf } from './profile'
import type { CachedReview } from './reviewCache'
import { decodeSaved, type SharedGame } from './share'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
// The Greek gift: 7. Bxh7+ is the game's 13th move.
const GREEK = ['e2e4', 'e7e6', 'd2d4', 'd7d5', 'b1c3', 'g8f6', 'e4e5', 'f6d7', 'g1f3', 'f8e7', 'f1d3', 'e8g8', 'd3h7', 'g8h7', 'f3g5', 'h7g8', 'd1h5', 'g8h8', 'h5h7']

const game = (grades: Record<number, MoveClass> = {}): SharedGame => ({
  startFen: START,
  moves: GREEK.slice(0, 17),
  headers: { White: 'hidden_handle', Black: 'them', BlackElo: '1500', Link: 'https://www.chess.com/game/live/1', Termination: 'hidden_handle won by resignation' },
  orientation: 'white',
  review: { depth: 16, scores: [], bestMoves: [], classes: GREEK.slice(0, 17).map((_, i) => grades[i + 1] ?? 'best') },
})

describe('readPosts', () => {
  const row = { id: 3, username: 'kate', at: '2026-12-22T10:00:00Z', kind: 'game', token: '1.abc', ply: null, say: ' hi ', facts: { accuracy: 91.2, change: 1e9, opening: 7 }, mine: false, likes: 2, liked: true }
  it('takes what the database sent, and leaves out what a post can’t be', () => {
    const [p] = readPosts({ posts: [row] })!
    expect(p).toMatchObject({ id: 3, say: 'hi', likes: 2, liked: true, avatarUrl: null })
    expect(p.facts).toMatchObject({ accuracy: 91.2, change: undefined, opening: undefined })
    expect(readPosts({ posts: [null, { ...row, kind: 'x' }, { ...row, kind: 'legendary' }, { ...row, id: '3' }, { ...row, token: null }, { ...row, kind: 'milestone', token: null }] })).toEqual([])
    expect(readPosts({ posts: [{ ...row, title: ' Mine ', starts: 3, ends: 9 }, { ...row, kind: 'milestone', token: null, facts: { what: 'rating', n: 1700, speed: 'Blitz' } }] })).toMatchObject([{ title: 'Mine', clip: [3, 9], ply: null }, { kind: 'milestone', clip: null, facts: { what: 'rating', n: 1700 } }])
    expect(readPosts(null)).toBeNull()
  })
  it('has who liked it, three at most, and nobody without a name', () => {
    const w = (username: unknown, avatar_url: unknown = null) => ({ username, avatar_url })
    const [p] = readPosts({ posts: [{ ...row, who: [w('kate', 'piece:queen'), w(7), null, w('tim'), w('amy'), w('zoe')] }] })!
    expect(p.who).toEqual([{ username: 'kate', avatarUrl: 'piece:queen' }, { username: 'tim', avatarUrl: null }, { username: 'amy', avatarUrl: null }])
    expect(readPosts({ posts: [row] })![0].who).toEqual([])
  })
  it('keeps facts to what they can be', () => {
    expect(readFacts({ level: 9, rating: -4, accuracy: 101, speed: 'x'.repeat(40) })).toMatchObject({ level: undefined, rating: undefined, accuracy: undefined, speed: 'x'.repeat(12) })
  })
})

describe('medalsOf', () => {
  it('has what whoever posted it earned, not their opponent', () => {
    expect(medalsOf(null)).toEqual([])
    expect(medalsOf(game({ 13: 'brilliant' }))).toEqual(['legendary'])
    expect(medalsOf(game({ 13: 'brilliant', 15: 'brilliant' }))).toEqual(['backToBack', 'legendary'])
    expect(medalsOf(game({ 14: 'brilliant' }))).toEqual([])
    expect(medalsOf({ ...game({ 14: 'brilliant' }), orientation: 'black' })).toEqual(['legendary'])
    expect(medalsOf({ startFen: START, moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], headers: {}, orientation: 'white' })).toEqual(['checkmate'])
  })
})

describe('positionsOf', () => {
  it('has the start, then the position after each move', () => {
    const all = positionsOf(game({ 13: 'brilliant' }))
    expect(all).toHaveLength(18)
    expect(all[0]).toEqual({ fen: START })
    expect(all[13]).toMatchObject({ label: '7. Bxh7+', from: 'd3', to: 'h7', captured: 'p', cls: 'brilliant' })
    expect(all[14].label).toBe('7… Kxh7')
  })
})

describe('bigMove', () => {
  it('is the loudest verdict, then the biggest swing; none when nothing stood out', () => {
    expect(bigMove(game({ 10: 'blunder', 13: 'brilliant' }))).toBe(13)
    expect(bigMove(game({ 6: 'great', 9: 'blunder', 12: 'mistake' }))).toBe(6)
    expect(bigMove(game())).toBeNull()
    expect(bigMove({ ...game(), review: undefined })).toBeNull()
  })
})

describe('tilesOf', () => {
  it('says an opening in a word or two', () => {
    expect(['Dutch Defense: Leningrad Variation', 'Italian Game', "Queen's Gambit Declined", 'English Opening, Great Snake', 'Ruy Lopez'].map(shortOpening)).toEqual(['Dutch', 'Italian', "Queen's Gambit", 'English', 'Ruy Lopez'])
  })
  it('has each kind’s own three', () => {
    expect(tilesOf({ kind: 'legendary', ply: 13, game: game(), facts: { opening: 'French Defense', rating: 1500 } })).toEqual([['French', 'Opening'], ['7', 'Move'], ['1500', 'Opponent']])
    expect(tilesOf({ kind: 'cassie', ply: null, game: game(), facts: { level: 3, accuracy: 97.42 } })).toEqual([['3', 'Level'], ['1000', 'Rating'], ['97.4', 'Accuracy']])
    expect(tilesOf({ kind: 'cassie', ply: null, game: game(), facts: { level: 3 } })[2]).toEqual([String(movesIn(game())), 'Moves'])
    expect(tilesOf({ kind: 'game', ply: null, game: game(), facts: { opening: 'French Defense', accuracy: 90, change: -3, speed: 'Rapid', time: '10 min' } })[2]).toEqual(['−3', 'Rapid'])
    expect(tilesOf({ kind: 'game', ply: null, game: game(), facts: { accuracy: 90, speed: 'Rapid', time: '10 min' } })).toEqual([['90.0', 'Accuracy'], ['10 min', 'Rapid']])
  })
})

describe('what a post plays', () => {
  const g = game({ 10: 'blunder', 13: 'brilliant' })
  it('is the one move, the clip, or the whole game', () => {
    expect(spanOf(g, { ply: 13, clip: null })).toEqual([12, 13])
    expect(spanOf(g, { ply: null, clip: [9, 14] })).toEqual([9, 14])
    expect(spanOf(g, { ply: null, clip: null })).toEqual([0, 17])
  })
  it('marks what stood out going by, and the one move whatever it was', () => {
    const quiet = game({ 9: 'good', 10: 'blunder' })
    expect([9, 10].map((n) => markOf(quiet, { ply: null, clip: [8, 12] }, n))).toEqual([undefined, 'blunder'])
    expect(markOf(quiet, { ply: 9, clip: null }, 9)).toBe('good')
  })
  it('opens around a move, a little of what followed it in view', () => {
    expect(clipAround(30, 80)).toEqual([25, 33])
    expect(clipAround(2, 80)).toEqual([0, 8])
    expect(clipAround(80, 80)).toEqual([72, 80])
    expect(clipAround(5, 7)).toEqual([0, 7])
  })
  it('slides without changing length', () => {
    expect(clipAt([20, 30], 75, 80)).toEqual([70, 80])
    expect(clipAt([20, 30], -4, 80)).toEqual([0, 10])
  })
  it('keeps a clip inside the game and to eight moves, whichever end is moved', () => {
    expect(clipTo([4, 10], 0, 12, 17)).toEqual([12, 13])
    expect(clipTo([4, 10], 1, 2, 17)).toEqual([1, 2])
    expect(clipTo([20, 40], 0, 3, 40)).toEqual([3, 11])
    expect(clipTo([0, 10], 1, 40, 40)).toEqual([32, 40])
    expect(clipTo([4, 10], 0, 17, 17)).toEqual([16, 17])
    expect(clipTo([4, 10], 1, 0, 17)).toEqual([0, 1])
  })
})

describe('headline', () => {
  const ended = (Result: string, orientation: 'white' | 'black' = 'white') => ({ ...game(), headers: { Result }, orientation })
  it('says how it went for whoever posted it', () => {
    expect(headline('game', ended('1-0'))).toBe('Won in 9 moves')
    expect(headline('game', ended('1-0', 'black'))).toBe('Lost in 9 moves')
    expect(headline('game', ended('1/2-1/2'))).toBe('Drew in 9 moves')
    expect(headline('game', ended('*'))).toBe('A game in 9 moves')
    expect(headline('cassie', ended('0-1', 'black'))).toBe('Beat Cassie')
    expect(headline('cassie', ended('0-1'))).toBe('Lost to Cassie')
    expect(headline('milestone', null, { what: 'rating', n: 1700, speed: 'Blitz' })).toBe('Reached 1700 in blitz')
    expect(headline('milestone', null, { what: 'xp', n: 2 })).toBe('Second in XP this week')
    expect(titleOf({ kind: 'game', title: 'My best yet', facts: {}, game: ended('1-0') })).toBe('My best yet')
  })
})

describe('coins', () => {
  const m = (what: 'rating' | 'wins' | 'xp', n: number, at: number): Milestone => ({ key: `${what}:${n}`, at, facts: { what, n } })
  const none = () => false
  it('are the newest not shown yet, nor posted; never a place in a week that is still on', () => {
    const list = [m('wins', 1000, 5), m('rating', 1800, 9), m('xp', 1, 99)]
    expect(freshCoin(list, [], none)).toBe(list[1])
    expect(freshCoin(list, ['rating:1800'], none)).toBe(list[0])
    expect(freshCoin(list, ['rating:1800'], (k) => k === 'wins:1000')).toBeNull()
    expect(freshCoin(list, list.map((x) => x.key), none)).toBeNull()
  })
})

describe('milestones', () => {
  it('are round numbers of wins and of Brilliant moves', () => {
    expect([99, 100, 260, 999, 1000, 2750].map((w) => winsMilestone(w, () => 5)?.facts.n)).toEqual([undefined, 100, 250, 500, 1000, 2000])
    expect(legendaryMilestone([9, 8, 7])).toBeNull()
    expect(legendaryMilestone([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2])).toEqual({ key: 'legendary:10', at: 11, facts: { what: 'legendary', n: 10 } })
    expect([reachedOf({ what: 'wins', n: 1000 }), quipOf({ what: 'wins', n: 3000 }), saidOf({ what: 'rating', n: 1800 }), headline('milestone', null, { what: 'wins', n: 1000 })]).toEqual(['1,000 games won', 'That’s a lot of annoyed people.', '1800! 1900 should be worried.', 'Won 1,000 games'])
  })
  const NOW = Date.UTC(2026, 11, 23, 12)
  const ago = (days: number, rating: number) => ({ at: NOW - days * 86400000, rating })
  const perf = (points: { at: number; rating: number }[], id = 'lichess:blitz') => ({ id, source: 'lichess', label: '', games: [], rating: null, points }) as Perf
  it('is a round hundred, the first time it’s reached', () => {
    expect(hundredOf([ago(9, 1650), ago(5, 1690), ago(2, 1704), ago(1, 1712)])).toEqual({ n: 1700, at: NOW - 2 * 86400000 })
    expect(hundredOf([ago(9, 1762), ago(5, 1690), ago(2, 1704)])).toBeNull()
    expect(hundredOf([ago(9, 1762)])).toBeNull()
    expect(hundredOf([ago(9, 480), ago(1, 700)])?.n).toBe(700)
    expect(hundredOf([])).toBeNull()
  })
  it('has a rating’s once a speed, while it’s news', () => {
    expect(ratingMilestones([perf([ago(9, 1690), ago(1, 1704)]), perf([ago(60, 1690), ago(50, 1704)], 'lichess:rapid')], NOW)).toEqual([{ key: 'rating:Blitz:1700', at: NOW - 86400000, facts: { what: 'rating', n: 1700, speed: 'Blitz', change: 14 } }])
  })
  it('has the week’s first three, and no worse place once told of a better', () => {
    const place = (n: number, week = 340) => ({ week: mondayOf(NOW), place: n, xp: { total: 900, week, month: week } })
    expect(mondayOf(NOW)).toBe('2026-12-21')
    expect(placeMilestone(place(2), () => false, NOW)).toMatchObject({ key: 'xp:2026-12-21:2', at: Date.UTC(2026, 11, 21), facts: { n: 2, xp: 340 } })
    expect(placeMilestone(place(2), (k) => k.endsWith(':1'), NOW)).toBeNull()
    expect(placeMilestone(place(1), (k) => k.endsWith(':2'), NOW)?.facts.n).toBe(1)
    expect(placeMilestone(place(4), () => false, NOW)).toBeNull()
    expect(placeMilestone(place(1, 90), () => false, NOW)).toBeNull()
    expect(placeMilestone({ ...place(1), week: '2026-12-14' }, () => false, NOW)).toBeNull()
  })
  it('has days in a row, the last round number passed', () => {
    expect(streakMilestone(6)).toBeNull()
    expect(streakMilestone(33, 6, NOW)).toEqual({ key: 'streak:30', at: NOW - 3 * 86400000, facts: { what: 'streak', n: 30, own: 6 } })
  })
})

describe('sharing', () => {
  const PGN = '[White "You"]\n[Black "Cassie Level 3"]\n[Result "1-0"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0'
  const mine = (over: Partial<MyGame> = {}): MyGame => ({ key: 'https://www.chess.com/game/live/1', source: 'chesscom', pgn: PGN, white: { name: 'hidden_handle' }, black: { name: 'them', rating: 1500 }, color: 'white', result: 'win', time: '10 min', moves: 20, endedAt: 1000, ...over })
  const played = (over: Partial<PlayedGame> = {}): PlayedGame => ({ id: 'a', pgn: PGN, result: 'win', reason: 'checkmate', color: 'white', level: 3, clock: 'none', takebacks: 0, hints: 0, endedAt: 1000, ...over })
  const review = { token: '1.x', accuracy: { white: 91.23, black: 60 }, brilliant: { white: 0, black: 0 } } as CachedReview

  it('never sends the name you played under, or where', () => {
    const sent = forFeed(game(), mine({ pgn: '[Termination "hidden_handle won by resignation"]\n\n1. e4' }), 'rookie', 'them')
    expect(sent.headers).toEqual({ White: 'rookie', Black: 'them', BlackElo: '1500', Result: '1-0', Termination: 'rookie won by resignation' })
    expect(JSON.stringify(sent)).not.toMatch(/hidden_handle|chess\.com/)
    expect(hashed(mine().key)).toMatch(/^[0-9a-f]{16}$/)
    expect(hashed('a')).not.toBe(hashed('b'))
  })
  const yours = (over: Partial<Yours> = {}): Yours => ({ games: [mine()], reviews: { [mine().key]: review }, moves: [], played: [], milestones: [], ...over })
  it('offers games you won and had reviewed, but not one shared already', () => {
    const key = mine().key
    expect(thingsFrom(yours(), {})).toMatchObject([{ kind: 'game', title: 'Beat them', key: hashed(key) }])
    expect(thingsFrom(yours(), { [hashed(key)]: 4 })).toEqual([])
    expect(thingsFrom(yours({ reviews: {} }), {})).toEqual([])
    expect(thingsFrom(yours({ games: [mine({ result: 'loss' })] }), {})).toEqual([])
  })
  it('offers a win over Cassie, made without help, and never a game with the coach', () => {
    const g = mine({ source: 'rookahead', key: 'pgn:1' })
    expect(gameThing(g, undefined, [played()])).toMatchObject({ kind: 'cassie', level: 3 })
    for (const p of [played({ hints: 1 }), played({ takebacks: 2 }), played({ coach: { mode: 'easy', stops: 0 } }), played({ pgn: PGN.replace('Cassie Level 3', 'Coach') })]) expect(gameThing(g, undefined, [p])).toBeNull()
    expect(gameThing({ ...g, result: 'loss' }, undefined, [played({ result: 'loss', hints: 1 })])).not.toBeNull()
    expect(gameThing(mine({ moves: 3 }), undefined, [])).toBeNull()
  })

  describe('Home’s two', () => {
    const legendary = (id: string, endedAt: number) => ({ ply: 13, fen: START, from: 'd3', to: 'h7', cls: 'brilliant', id, game: mine({ key: id, endedAt }), review }) as unknown as LegendaryEntry
    const mile = (at: number): Milestone => ({ key: 'rating:Blitz:1700', at, facts: { what: 'rating', n: 1700, speed: 'Blitz' } })
    const moves = [legendary('new', 500), legendary('old', 100)]
    const keys = (y: Yours, shared: Record<string, number> = {}) => momentsFrom(y, shared).map((t) => `${t.title} ${t.at}`)
    it('are the latest Brilliant move and the latest milestone, the newer first; shared, the one before comes', () => {
      const y = yours({ moves, milestones: [mile(300)] })
      expect(keys(y)).toEqual(['Brilliant move 500', 'Reached 1700 300'])
      expect(keys(y, { [hashed('new#13')]: 1 })).toEqual(['Reached 1700 300', 'Brilliant move 100'])
      expect(keys(y, { [hashed('rating:Blitz:1700')]: 1 })).toEqual(['Brilliant move 500', 'Brilliant move 100'])
      expect(keys(y, { [hashed('new#13')]: 1, [hashed('old#13')]: 2, [hashed('rating:Blitz:1700')]: 3 })).toEqual([])
    })
    it('count the first win at each of Cassie’s levels only', () => {
      const g = (endedAt: number) => mine({ source: 'rookahead', key: `pgn:${endedAt}`, endedAt })
      const y = yours({ games: [g(900), g(800), g(700)], played: [played({ endedAt: 900 }), played({ endedAt: 800, level: 4 }), played({ endedAt: 700 })] })
      expect(keys(y)).toEqual(['Beat Cassie 800', 'Beat Cassie 700'])
    })
  })

  it('names a post for what’s shown of it, and leaves an opponent out of a Brilliant one', async () => {
    const g = game({ 13: 'brilliant' })
    g.review = { ...g.review!, scores: Array.from({ length: 18 }, () => ({ type: 'cp', value: 20 })), bestMoves: Array.from({ length: 17 }, () => null) }
    const ready: Ready = { thing: { ...gameThing(mine(), review, [])! }, game: forFeed(g, mine(), 'rookie', 'them'), facts: { accuracy: 91.2, rating: 1500 }, legendary: [13] }
    expect(firstPart(ready)).toEqual({ ply: null, clip: [8, 16] })
    expect(kindOf(ready, { ply: 13, clip: null })).toBe('legendary')
    expect(kindOf(ready, { ply: 12, clip: null })).toBe('game')
    const one = await sharing(ready, { ply: 13, clip: null }, ' ', ' hi ')
    expect(one).toMatchObject({ kind: 'legendary', key: hashed(`${mine().key}#13`), title: '', say: 'hi', ply: 13 })
    expect((await decodeSaved(one.token!))!.headers).toMatchObject({ White: 'rookie', Black: 'Opponent' })
    const clip = await sharing(ready, { ply: null, clip: [2, 9] }, 'Mine', '')
    expect(clip).toMatchObject({ kind: 'game', key: hashed(mine().key), clip: [2, 9], title: 'Mine' })
    expect((await decodeSaved(clip.token!))!.headers.Black).toBe('them')
    // Opened for its Brilliant move, a clip of it keeps the name, and it isn't offered again.
    const opened = { ...ready, thing: { ...ready.thing, ply: 13 } }
    expect(await sharing(opened, firstPart(opened), '', '')).toMatchObject({ kind: 'game', key: hashed(`${mine().key}#13`), title: 'Found a Brilliant move' })
    expect(await sharing(opened, { ply: null, clip: [0, 8] }, '', '')).toMatchObject({ key: hashed(mine().key), title: '' })
  })
  it('opens a game that has no review on its last moves', async () => {
    const g = mine({ result: 'loss', color: 'black', white: { name: 'them' }, black: { name: 'hidden_handle' }, pgn: PGN.replace('Cassie Level 3', 'hidden_handle') })
    const r = (await readyThing(gameThing(g, undefined, [])!, [g], 'rookie'))!
    expect(r.game!.headers).toMatchObject({ White: 'them', Black: 'rookie', Result: '1-0' })
    expect(JSON.stringify(r.game)).not.toContain('hidden_handle')
    expect(firstPart(r)).toEqual({ ply: null, clip: [0, 7] })
  })
})
