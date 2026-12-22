import { describe, expect, it } from 'vitest'
import type { MoveClass } from './classify'
import { readFacts, readPosts } from './feed'
import { momentsOf, movesIn, positionsOf, shortOpening, tilesOf } from './feedGame'
import { forFeed, hashed, thingsFrom } from './feedThings'
import type { PlayedGame } from './games'
import type { MyGame } from './myGames'
import type { CachedReview } from './reviewCache'
import type { SharedGame } from './share'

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
    expect(readPosts({ posts: [null, { ...row, kind: 'x' }, { ...row, kind: 'legendary' }, { ...row, id: '3' }] })).toEqual([])
    expect(readPosts(null)).toBeNull()
  })
  it('keeps facts to what they can be', () => {
    expect(readFacts({ level: 9, rating: -4, accuracy: 101, speed: 'x'.repeat(40) })).toMatchObject({ level: undefined, rating: undefined, accuracy: undefined, speed: 'x'.repeat(12) })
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

describe('momentsOf', () => {
  it('goes through the moves that stood out in order, and ends on the last', () => {
    expect(momentsOf(game({ 10: 'blunder', 13: 'brilliant' }))).toEqual([
      { from: 6, to: 10, grade: 'blunder' },
      { from: 10, to: 13, grade: 'brilliant' },
      { from: 13, to: 17 },
    ])
  })
  it('stops at three before the end, the best verdicts first, and never at two side by side', () => {
    const list = momentsOf(game({ 2: 'mistake', 5: 'blunder', 6: 'great', 9: 'blunder', 12: 'mistake', 13: 'brilliant' }))
    expect(list.map((m) => m.to)).toEqual([6, 9, 13, 17])
  })
  it('is the end alone when nothing stood out, or there’s no review', () => {
    expect(momentsOf(game())).toEqual([{ from: 13, to: 17 }])
    expect(momentsOf({ ...game(), review: undefined })).toEqual([{ from: 13, to: 17 }])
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

describe('sharing', () => {
  const PGN = '[White "You"]\n[Black "Cassie Level 3"]\n[Result "1-0"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0'
  const mine = (over: Partial<MyGame> = {}): MyGame => ({ key: 'https://www.chess.com/game/live/1', source: 'chesscom', pgn: PGN, white: { name: 'hidden_handle' }, black: { name: 'them', rating: 1500 }, color: 'white', result: 'win', time: '10 min', moves: 20, endedAt: 1000, ...over })
  const played = (over: Partial<PlayedGame> = {}): PlayedGame => ({ id: 'a', pgn: PGN, result: 'win', reason: 'checkmate', color: 'white', level: 3, clock: 'none', takebacks: 0, hints: 0, endedAt: 1000, ...over })
  const review = { token: '1.x', accuracy: { white: 91.23, black: 60 }, brilliant: { white: 0, black: 0 } } as CachedReview

  it('never sends the name you played under, or where', () => {
    const sent = forFeed(game(), mine({ pgn: '[Termination "hidden_handle won by resignation"]\n\n1. e4' }), 'rookie', 'them')
    expect(sent.headers).toEqual({ White: 'rookie', Black: 'them', BlackElo: '1500', Termination: 'rookie won by resignation' })
    expect(JSON.stringify(sent)).not.toMatch(/hidden_handle|chess\.com/)
    expect(hashed(mine().key)).toMatch(/^[0-9a-f]{16}$/)
    expect(hashed('a')).not.toBe(hashed('b'))
  })
  it('offers games you won and had reviewed, but not one shared already', () => {
    const key = mine().key
    expect(thingsFrom([mine()], { [key]: review }, [], [], [])).toMatchObject([{ kind: 'game', title: 'Beat them', key: hashed(key) }])
    expect(thingsFrom([mine()], { [key]: review }, [], [], [hashed(key)])).toEqual([])
    expect(thingsFrom([mine()], {}, [], [], [])).toEqual([])
    expect(thingsFrom([mine({ result: 'loss' })], { [key]: review }, [], [], [])).toEqual([])
  })
  it('offers a win over Cassie, made without help, and never one over the coach', () => {
    const g = mine({ source: 'rookahead', key: 'pgn:1' })
    expect(thingsFrom([g], {}, [], [played()], [])).toMatchObject([{ kind: 'cassie', level: 3 }])
    for (const p of [played({ hints: 1 }), played({ takebacks: 2 }), played({ pgn: PGN.replace('Cassie Level 3', 'Coach') })]) expect(thingsFrom([g], {}, [], [p], [])).toEqual([])
  })
})
