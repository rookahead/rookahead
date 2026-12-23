import { describe, expect, it } from 'vitest'
import { clipOf, fromChesscomGame, fromLichessGame, movesOf, openingFamily, yearOf, type YearGame } from './year'
import { hourName, onGames, ratingStory, totals, worstTitle } from './yearWords'

const MATE = 'e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2 Nf3#'
const at = (month: number, day: number, hour = 12) => new Date(2026, month, day, hour).getTime()
const game = (over: Partial<YearGame> = {}): YearGame => ({ url: 'u', start: at(4, 1), end: at(4, 1) + 600_000, speed: 'rapid', slow: false, rated: true, color: 'white', result: 'win', ending: 'resign', after: 1500, theirs: 1500, opponent: 'Someone', opening: 'Italian Game', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6', ...over })
const year = (games: YearGame[]) => yearOf(games, 'chesscom', 'me')!

describe('reading a game', () => {
  it('takes a PGN’s moves without its clocks and numbers', () => {
    expect(movesOf('[Event "x"]\n[Link "https://a.b/1-0"]\n\n1. e4 {[%clk 0:09:59.9]} 1... e5 {[%clk 0:09:58]} 2. Nf3 $1 Nc6 1/2-1/2\n')).toBe('e4 e5 Nf3 Nc6')
  })

  it('sees a Chess.com game from the player’s side', () => {
    const g = fromChesscomGame(
      { url: 'u', pgn: '[UTCDate "2026.05.01"]\n[UTCTime "10:00:00"]\n\n1. e4 e5 0-1', timeClass: 'blitz', timeControl: '180', endTime: Date.UTC(2026, 4, 1, 10, 5) / 1000, rated: true, white: { username: 'Foe', rating: 1600, result: 'checkmated' }, black: { username: 'Me', rating: 1510, result: 'win' } },
      'me',
    )
    expect(g).toMatchObject({ color: 'black', result: 'win', ending: 'mate', after: 1510, theirs: 1600, opponent: 'Foe', moves: 'e4 e5' })
    expect(g.end - g.start).toBe(300_000)
  })

  it('sees a Lichess game from the player’s side', () => {
    const g = fromLichessGame({ id: 'abcdefgh', rated: true, variant: 'standard', status: 'outoftime', speed: 'blitz', createdAt: 1, lastMoveAt: 9, winner: 'black', moves: 'e4 e5', players: { white: { user: { name: 'Me', id: 'me' }, rating: 1500, ratingDiff: -6 }, black: { aiLevel: 3 } } }, 'ME')
    expect(g).toMatchObject({ color: 'white', result: 'loss', ending: 'time', before: 1500, after: 1494, opponent: 'the computer' })
  })
})

describe('openingFamily', () => {
  it('is one name for both sites’ ways of writing it', () => {
    for (const name of ['Italian Game: Two Knights Defense, Open', 'Italian Game Two Knights Defense', 'Giuoco Piano Game']) expect(openingFamily(name)).toBe('Italian Game')
    expect(openingFamily('Queens Gambit Declined Exchange Variation')).toBe("Queen's Gambit Declined")
    expect(openingFamily("Queen's Gambit Declined: Exchange Variation")).toBe("Queen's Gambit Declined")
    expect(openingFamily('Kings Indian Defense Averbakh Variation')).toBe("King's Indian Defense")
    expect(openingFamily('Caro Kann Defense Advance Variation')).toBe('Caro-Kann Defense')
    expect(openingFamily('Ruy Lopez Opening Morphy Defense')).toBe('Ruy Lopez')
    expect(openingFamily('Queens Pawn Opening Accelerated London System')).toBe('London System')
  })
})

describe('clipOf', () => {
  const end = (moves: string, id: string) => clipOf(moves)!.pieces.find((p) => p.id === id)!

  it('follows each piece, and says when one is taken', () => {
    const clip = clipOf(MATE, 9)!
    expect(clip.moves).toHaveLength(9)
    expect(clip.mated).toBe('e1')
    expect(clip.pieces.find((p) => p.id === 'd8')!.at.at(-1)).toBe('e4')
    expect(end(MATE, 'g2').at.at(-1)).toBeNull()
  })

  it('moves the rook when castling, takes en passant, and promotes', () => {
    const castle = 'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O'
    expect(end(castle, 'e1').at.at(-1)).toBe('g1')
    expect(end(castle, 'h1').at.at(-1)).toBe('f1')
    expect(end('e4 a6 e5 d5 exd6', 'd7').at.at(-1)).toBeNull()
    expect(end('a4 b5 axb5 a6 bxa6 Bb7 axb7 h6 bxa8=Q', 'a2')).toMatchObject({ at: expect.arrayContaining(['a8']) })
    expect(end('a4 b5 axb5 a6 bxa6 Bb7 axb7 h6 bxa8=Q', 'a2').as.at(-1)).toBe('Q')
  })

  it('is null for moves that can’t be played', () => expect(clipOf('e4 e4')).toBeNull())
})

describe('yearOf', () => {
  it('is null without a game', () => expect(yearOf([], 'lichess', 'me')).toBeNull())

  it('leaves out what there are too few games for', () => {
    const y = year([game()])
    expect(y).toMatchObject({ games: 1, won: 1, rating: undefined, opening: undefined, hour: undefined, worst: undefined, days: 1, kind: { name: 'The Brave Pawn' } })
    expect(totals(y).length).toBe(3)
  })

  it('counts months, days in a row and wins in a row in the order they were played', () => {
    const y = year([game({ end: at(5, 3) }), game({ end: at(5, 1) }), game({ end: at(5, 2), result: 'loss' }), game({ end: at(8, 9) })])
    expect(y.months[5]).toBe(3)
    expect(y.months[8]).toBe(1)
    expect(y).toMatchObject({ days: 3, streak: 2 })
  })

  it('finds the best win and the quickest mate', () => {
    const y = year([game({ theirs: 1900, ending: 'left' }), game({ theirs: 1700 }), game({ theirs: 1600 }), game({ result: 'loss', ending: 'mate', moves: MATE }), game({ result: 'loss', ending: 'time', moves: 'e4 e5 Nf3 Nc6' })])
    expect(y.best).toMatchObject({ theirs: 1700, above: 200 })
    expect(y.worst).toMatchObject({ ending: 'mate', length: 7, favourite: true })
    expect(worstTitle(y.worst!)).toEqual(['Mated in 7', 'moves, in your favourite opening'])
  })

  it('keeps the best rating on the line, and both its ends', () => {
    const y = year(Array.from({ length: 60 }, (_, i) => game({ end: at(0, 1) + i * 86_400_000, after: i === 37 ? 1800 : 1500 + i })))
    expect(y.rating).toMatchObject({ from: 1500, to: 1559, best: 1800 })
    expect(y.rating!.line[0]).toBe(1500)
    expect(y.rating!.line.at(-1)).toBe(1559)
    expect(y.rating!.line).toContain(1800)
  })

  it('doesn’t let a lucky few games beat a good hour', () => {
    const games = [...Array.from({ length: 60 }, (_, i) => game({ start: at(2, 1, 20), result: i < 42 ? 'win' : 'loss' })), ...Array.from({ length: 30 }, (_, i) => game({ start: at(2, 1, 1), result: i < 9 ? 'win' : 'loss' })), ...Array.from({ length: 5 }, (_, i) => game({ start: at(2, 1, 9), result: i < 4 ? 'win' : 'loss' }))]
    expect(year(games).hour).toMatchObject({ best: 20, win: 0.7, late: 0.3 })
  })
})

describe('the words', () => {
  const rating = (from: number, to: number, best: number) => ratingStory({ speed: 'blitz', from, to, best, line: [] })
  it('tells a rating’s year kindly', () => {
    expect(rating(1400, 1824, 1824)).toMatchObject({ big: 'Up 424', way: 'up' })
    expect(rating(1400, 1380, 1520)).toMatchObject({ big: '1,520', way: 'best' })
    expect(rating(1400, 1200, 1410)).toMatchObject({ big: 'Down 200', way: 'down' })
    expect(rating(1400, 1397, 1410)).toMatchObject({ big: '1,397', way: 'same' })
  })
  it('names the hours', () => expect([0, 1, 12, 21].map(hourName)).toEqual(['Midnight', '1 am', 'Noon', '9 pm']))
  it('doesn’t make a big thing of a few games', () => expect(onGames(year([game()])).text).not.toMatch(/days|hours/))
})
