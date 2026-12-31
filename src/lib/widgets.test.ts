import { describe, expect, it } from 'vitest'
import { OPENINGS } from './courses'
import { tally, tallyToday } from './dailyTally'
import { changeWidget, cleanWidgets, dailyLeft, keepOrder, rowOf, studying, targetOf, type RowFacts, type WidgetId } from './widgets'

const base: RowFacts = {
  dailyDone: false,
  reviews: { count: 0, target: 5, waiting: 4, justPlayed: false },
  mistakes: { count: 0, target: 3, waiting: 671 },
  played: { count: 0, target: 1, here: true },
  moments: 2,
  rated: true,
  opening: true,
  phase: true,
}
/** The row as words, what's done in brackets. */
const row = (f: Partial<RowFacts>, last?: WidgetId[]) => rowOf({ ...base, ...f }, last).map((c) => (c.done ? `(${c.id})` : c.id)).join(' ')

describe('rowOf', () => {
  it('starts with what ends today, then goals, what to post, and your numbers', () => {
    expect(row({})).toBe('daily reviews mistakes played moments rating opening phase')
  })

  it('puts a game you have just played first, until the goal is met', () => {
    expect(row({ reviews: { ...base.reviews, justPlayed: true } })).toMatch(/^reviews daily mistakes/)
    expect(row({ reviews: { ...base.reviews, count: 5, justPlayed: true } })).toMatch(/^daily mistakes .*\(reviews\)$/)
  })

  it('puts the goal nearest to done first, and what is done today at the end', () => {
    expect(row({ dailyDone: true, reviews: { ...base.reviews, count: 2 }, mistakes: { ...base.mistakes, count: 2 }, played: { count: 1, target: 1, here: true } })).toBe('mistakes reviews moments rating opening phase (daily) (played)')
  })

  it('leaves out a card with nothing to do or say', () => {
    expect(row({ reviews: { ...base.reviews, waiting: 0 }, played: { ...base.played, here: false }, moments: 0, rated: false })).toBe('daily mistakes opening phase')
    expect(row({ mistakes: { ...base.mistakes, waiting: 0 }, phase: false, opening: false })).toBe('daily reviews played moments rating')
  })

  it('counts a goal as done once there is nothing left for it', () => {
    expect(row({ reviews: { count: 2, target: 5, waiting: 0, justPlayed: false } })).toMatch(/\(reviews\)$/)
    expect(row({ mistakes: { count: 1, target: 3, waiting: 0 } })).toMatch(/\(mistakes\)$/)
  })

  it('has no opening until you are part way through one', () => {
    expect(row({ opening: false })).not.toMatch('opening')
    expect(row({ mistakes: { ...base.mistakes, waiting: 0 }, played: { ...base.played, here: false }, moments: 0, rated: false, opening: false, phase: false })).toBe('daily reviews')
  })

  it('keeps the place of a card still on its way, if it was there last time', () => {
    const f = { moments: null, phase: null, mistakes: { ...base.mistakes, waiting: null } }
    expect(row(f, ['mistakes', 'moments', 'phase'])).toBe(row({}))
    expect(row(f)).toBe('daily reviews played rating opening')
  })
})

describe('keepOrder', () => {
  it('leaves the cards where they are, lets one go, and brings a new one in where it belongs', () => {
    expect(keepOrder(['daily', 'reviews', 'rating'], ['reviews', 'rating', 'daily'])).toEqual(['daily', 'reviews', 'rating'])
    expect(keepOrder(['daily', 'moments', 'rating'], ['daily', 'rating'])).toEqual(['daily', 'rating'])
    expect(keepOrder(['daily', 'reviews', 'rating'], ['daily', 'reviews', 'moments', 'rating'])).toEqual(['daily', 'reviews', 'moments', 'rating'])
    expect(keepOrder(['daily'], ['reviews', 'daily', 'phase'])).toEqual(['reviews', 'daily', 'phase'])
  })
})

describe('what you can set', () => {
  it('reads what is saved safely, from the older rows too', () => {
    expect(cleanWidgets('nonsense')).toEqual([])
    expect(cleanWidgets([{ id: 'reviews', target: 99 }, { id: 'played', target: 0 }, { id: 'accuracy' }, { id: 'reviews', target: 2 }, { id: 'phase', target: 4 }, null, { id: 'rating', speed: 'turbo' }])).toEqual([{ id: 'reviews', target: 10 }, { id: 'played', target: 1 }, { id: 'phase' }, { id: 'rating' }])
    expect(cleanWidgets([{ id: 'rating', speed: 'blitz' }])).toEqual([{ id: 'rating', speed: 'blitz' }])
  })

  it('changes one and leaves the rest', () => {
    const saved = changeWidget(cleanWidgets([{ id: 'reviews', target: 2 }]), 'mistakes', { target: 6 })
    expect([targetOf(saved, 'reviews'), targetOf(saved, 'mistakes'), targetOf(saved, 'played')]).toEqual([2, 6, 1])
    expect(targetOf(changeWidget(saved, 'reviews', { target: 5 }), 'reviews')).toBe(5)
  })
})

describe('studying', () => {
  it('goes on with the opening begun last that has lines left', () => {
    const all = (id: string) => Object.fromEntries(Array.from({ length: OPENINGS.find((o) => o.id === id)!.lines }, (_, i) => [`${id}/l${i}`, 2 as const]))
    expect(studying(undefined)).toBeNull()
    expect(studying({ 'scotch-game/a': 2, 'caro-kann/a': 2, 'caro-kann/b': 1 })).toMatchObject({ opening: { id: 'caro-kann' }, known: 1 })
    expect(studying({ 'scotch-game/a': 2, ...all('caro-kann') })?.opening.id).toBe('scotch-game')
    expect(studying(all('caro-kann'))).toBeNull()
    expect(studying({ 'gone/a': 2 })).toBeNull()
  })

  it('waits until you know a line', () => {
    expect(studying({ 'evans-gambit/castle': 1 })).toBeNull()
    expect(studying({ 'scotch-game/a': 2, 'evans-gambit/castle': 1 })?.opening.id).toBe('scotch-game')
  })
})

describe('dailyLeft', () => {
  it('counts to midnight UTC, when the puzzle changes, wherever you are', () => {
    expect(dailyLeft(new Date('2026-12-26T08:30Z'))).toBe('15h left')
    expect(dailyLeft(new Date('2026-12-26T23:20Z'))).toBe('40m left')
    // 3:39 in the morning of 1 January in India: still 31 December's puzzle.
    expect(dailyLeft(new Date('2027-01-01T03:39+05:30'))).toBe('1h left')
  })
})

describe('tally', () => {
  const store = () => {
    const m = new Map<string, string>()
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as unknown as Storage
  }

  it('counts today and starts again tomorrow', () => {
    const s = store()
    const today = new Date(2026, 10, 19, 10)
    tally('review', s, today)
    tally('review', s, today)
    tally('puzzle', s, today)
    expect(tallyToday('review', s, today)).toBe(2)
    expect(tallyToday('puzzle', s, today)).toBe(1)
    expect(tallyToday('review', s, new Date(2026, 10, 20, 9))).toBe(0)
  })
})
