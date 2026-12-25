import { describe, expect, it } from 'vitest'
import { badgeTitle, canClaim, earnedLately, joinedLately, readBadges, readMine } from './badges'

describe('readBadges', () => {
  it('puts them in the order they are shown, once each', () => {
    expect(readBadges([{ kind: 'bug', no: null }, { kind: 'founder', no: 23 }, { kind: 'bug', no: null }])).toEqual([
      { kind: 'founder', no: 23 },
      { kind: 'bug', no: null },
    ])
  })

  it('leaves out what it does not know', () => {
    for (const raw of [null, undefined, 'x', {}, [null, 3, { kind: 'king' }]]) expect(readBadges(raw)).toEqual([])
    expect(readBadges([{ kind: 'tester', no: 4 }])).toEqual([{ kind: 'tester', no: null }])
  })

  it('names them', () => {
    expect(badgeTitle({ kind: 'founder', no: 23 })).toBe('Founding member #23')
    expect(badgeTitle({ kind: 'bug', no: null })).toBe('Bug hunter')
    expect(badgeTitle({ kind: 'first', no: 2 })).toBe('First five #2')
  })
})

describe('readMine', () => {
  const at = '2026-12-15T10:00:00Z'
  it('reads how yours stand', () => {
    expect(readMine({ badges: [{ kind: 'founder', no: 3, at }], left: 97, days: 3, tester: { day: 5, open: false } })).toEqual({
      badges: [{ kind: 'founder', no: 3 }],
      given: { founder: Date.parse(at) },
      left: 97,
      resting: false,
      days: 3,
      tester: { day: 5, open: false },
      invited: [],
    })
    expect(readMine({ badges: [], left: 100, days: 1, tester: null })).toMatchObject({ badges: [], days: 1, tester: null })
    expect(readMine({ badges: [], left: 100, days: 1, tester: { day: null, open: true } })?.tester).toEqual({ day: null, open: true })
    for (const raw of [null, undefined, 'x', {}, { badges: 3 }]) expect(readMine(raw)).toBeNull()
  })

  it('can claim after three days, once, while there are any', () => {
    const on = (o: object) => canClaim(readMine({ badges: [], left: 5, days: 3, tester: null, ...o }))
    expect(on({})).toBe(true)
    expect(on({ days: 2 })).toBe(false)
    expect(on({ left: 0 })).toBe(false)
    expect(on({ badges: [{ kind: 'founder', no: 1, at }] })).toBe(false)
    expect(canClaim(null)).toBe(false)
  })

  it('tells of the ones that came by themselves, for a month', () => {
    const m = readMine({ badges: [{ kind: 'founder', no: 1, at }, { kind: 'tester', no: null, at }], left: 5, days: 3, tester: null })
    const then = Date.parse(at)
    expect(earnedLately(m, then + 1000)).toEqual(['tester'])
    expect(earnedLately(m, then + 31 * 24 * 3_600_000)).toEqual([])
  })

  it('reads who joined with your link, and tells of them for a month', () => {
    const friend = (username: string, day: string) => ({ username, avatar_url: null, days: 2, at: `2026-12-${day}T10:00:00Z` })
    const m = readMine({ badges: [], left: 5, days: 3, tester: null, invited: [friend('a_friend', '01'), null, { days: 3 }, friend('another', '15')] })
    expect(m?.invited).toEqual([
      { username: 'a_friend', avatarUrl: null, days: 2, at: Date.parse('2026-12-01T10:00:00Z') },
      { username: 'another', avatarUrl: null, days: 2, at: Date.parse(at) },
    ])
    expect(joinedLately(m, Date.parse(at) + 1000).map((f) => f.username)).toEqual(['another', 'a_friend'])
    expect(joinedLately(m, Date.parse('2027-01-05T10:00:00Z')).map((f) => f.username)).toEqual(['another'])
    expect(joinedLately(null)).toEqual([])
  })
})
