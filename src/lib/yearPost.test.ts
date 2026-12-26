import { describe, expect, it } from 'vitest'
import { readPosts } from './feed'
import { headline, tilesOf } from './feedGame'
import { rewindThing, sharing } from './feedThings'
import { clipOf, type Year } from './year'
import { CARD_COLOR, packCard, readCard, type CardId } from './yearPost'
import { onCard, totals, voiceOf, worstTitle } from './yearWords'

const NAME = 'Some_Very_Long_Username_1'
const MATE = 'e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2 Nf3#'
const moment = { url: 'https://x', color: 'white' as const, opponent: 'a_name_of_twenty_five_ch', theirs: 1901, above: 171, ending: 'mate' as const, length: 107, noQueen: true, clip: clipOf(MATE, 9)! }
const year: Year = {
  site: 'chesscom',
  name: NAME,
  games: 12843,
  won: 6021,
  drawn: 400,
  months: Array(12).fill(1284),
  played: 4 * 86_400_000 + 1,
  rating: { speed: 'correspondence', from: 1412, to: 2136, best: 2199, line: [1412, 1500, 1501, 1502, 1503, 1504, 1505, 1506, 1507, 2199, 2100, 2101, 2136] },
  opening: { name: "Queen's Gambit Declined", games: 627, share: 0.4, color: 'black', clip: clipOf('d4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7')! },
  hour: { best: 21, win: 0.6123456789012345, late: 0.3312345678901234, rates: Array.from({ length: 24 }, (_, i) => (i === 7 ? null : 0.4567 + i / 100)) },
  best: moment,
  worst: { ...moment, favourite: false },
  days: 365,
  streak: 41,
  mates: 2301,
  kind: { name: 'The Promoted Pawn', piece: 'queen' },
}
const CARDS = Object.keys(CARD_COLOR) as CardId[]
/** As the database has it: with a space after each comma and colon. */
const stored = (o: object) => JSON.stringify(o, null, 1).replace(/\n\s*/g, ' ')
const back = (id: CardId, y = year) => readCard(JSON.parse(JSON.stringify(packCard({ id, year: y }))))

describe('a card on the feed', () => {
  it('fits, and never has the name they play under', () => {
    for (const id of CARDS) {
      const facts = stored(packCard({ id, year }))
      expect(facts.length, id).toBeLessThanOrEqual(400)
      expect(facts, id).not.toContain(NAME)
    }
  })

  it('is the same card again', () => {
    for (const id of CARDS) expect(onCard(id, back(id)!.year), id).toEqual(onCard(id, year))
    expect(back('games')!.year).toMatchObject({ name: '', games: 12843, months: year.months })
    expect(back('rating')!.year.rating).toEqual(year.rating)
    expect(back('opening')!.year.opening).toMatchObject({ name: "Queen's Gambit Declined", games: 627, color: 'black', clip: year.opening!.clip })
    expect(back('hour')!.year.hour!.rates[7]).toBeNull()
    expect(back('best')!.year.best).toMatchObject({ theirs: 1901, above: 171, clip: moment.clip, opponent: '' })
    expect(worstTitle(back('worst')!.year.worst!)).toEqual(worstTitle(year.worst!))
    expect(back('worst')!.year.worst!.clip.mated).toBe('e1')
    expect(totals(back('you')!.year)).toEqual(totals(year))
  })

  it('names who beat them only where the card does', () => {
    expect(packCard({ id: 'worst', year: { ...year, worst: { ...year.worst!, favourite: true } } })).not.toHaveProperty('opponent')
    expect(packCard({ id: 'best', year })).not.toHaveProperty('opponent')
  })

  it('keeps Cassie’s line for any name, in lists of two and of three', () => {
    for (const name of ['a', 'Hikaru', 'rookie_moves', 'zz_9']) {
      const y = { ...year, name }
      for (const id of CARDS) expect(onCard(id, back(id, y)!.year)).toEqual(onCard(id, y))
      expect(voiceOf(name)).toBe(voiceOf(name.toUpperCase()))
    }
  })

  it('shows a card with little on it', () => {
    const few: Year = { ...year, games: 1, won: 0, days: 1, streak: 0, mates: 0, rating: undefined, best: undefined, hour: undefined }
    expect(totals(back('you', few)!.year)).toEqual(totals(few))
  })

  it('leaves out what can’t be drawn', () => {
    const pack = (id: CardId, over: object) => readCard({ ...packCard({ id, year }), ...over })
    const bad = [
      readCard(null),
      readCard({ card: 'x' }),
      readCard({ card: 'toString' }),
      ...CARDS.map((card) => readCard({ card })),
      pack('games', { months: [1, 2] }),
      pack('rating', { best: 3000 }),
      pack('rating', { points: [1412] }),
      pack('hour', { rates: Array(24).fill(null) }),
      pack('hour', { best: 24 }),
      pack('opening', { line: 'e4 e4' }),
      pack('opening', { color: 'red' }),
      pack('best', { fen: 'nonsense' }),
      pack('best', { line: MATE }),
      pack('worst', { opponent: undefined }),
      pack('you', { kind: 'The Worst Player' }),
    ]
    bad.forEach((c, i) => expect(c, String(i)).toBeNull())
  })
})

describe('a rewind post', () => {
  const row = { id: 3, username: 'kate', at: '2026-12-26T10:00:00Z', kind: 'rewind', token: null, title: '', say: '', facts: packCard({ id: 'best', year }), mine: false, likes: 0, liked: false }
  it('is read with its card, and left out without one', () => {
    expect(readPosts({ posts: [row, { ...row, facts: { card: 'best' } }] })).toMatchObject([{ kind: 'rewind', card: { id: 'best' } }])
    expect(readPosts({ posts: [{ ...row, kind: 'milestone', token: null, facts: { what: 'rating', n: 1700 } }] })![0].card).toBeNull()
  })

  it('is named, has no tiles, and goes up as its card alone', async () => {
    expect(headline('rewind', null)).toBe('My 2026 rewind')
    expect(tilesOf({ kind: 'rewind', facts: {}, ply: null, game: null })).toEqual([])
    const thing = rewindThing('best', year)
    const none = { ply: null, clip: null }
    const up = await sharing({ thing, game: null, facts: {}, legendary: [] }, none, '', ' hi ')
    expect(up).toMatchObject({ kind: 'rewind', token: null, title: '', say: 'hi', facts: { card: 'best', theirs: 1901 } })
    expect(up.key).toMatch(/^[0-9a-f]{16}$/)
    expect(rewindThing('best', { ...year, name: NAME.toUpperCase() }).key).toBe(thing.key)
    expect(rewindThing('worst', year).key).not.toBe(thing.key)
  })
})
