import { describe, expect, it } from 'vitest'
import { readDay, readTalk, saidAgo, threads } from './daily'

const row = (id: number, more: object = {}) => ({ id, parent: null, at: '2026-12-31T10:00:00Z', username: `user${id}`, avatar_url: null, say: `words ${id}`, mine: false, likes: 0, liked: false, ...more })

describe('the daily puzzle’s people', () => {
  it('reads a day', () => {
    expect(readDay({ solved: 2, who: [{ username: 'ann', avatar_url: null }, { nope: 1 }], mine: true, comments: 1, talkers: [], may: true })).toEqual({
      solved: 2,
      who: [{ username: 'ann', avatarUrl: null }],
      mine: true,
      comments: 1,
      talkers: [],
      may: true,
    })
    expect(readDay(null)).toBeNull()
    expect(readDay({})).toBeNull()
  })

  it('reads the talk, a comment taken down with nobody and no words', () => {
    const talk = readTalk([row(1), { id: 2, parent: null, at: '', gone: true }, row(3, { parent: 2 }), { id: 4, say: 'nobody' }])!
    expect(talk.map((c) => [c.id, c.by?.username ?? null, c.say])).toEqual([
      [1, 'user1', 'words 1'],
      [2, null, ''],
      [3, 'user3', 'words 3'],
    ])
    expect(readTalk({ error: 1 })).toBeNull()
  })

  it('says how long ago', () => {
    const now = Date.UTC(2026, 11, 31)
    expect([0, 5, 59, 60, 23 * 60, 24 * 60, 72 * 60].map((m) => saidAgo(now - m * 60_000, now))).toEqual(['now', '5m', '59m', '1h', '23h', '1d', '3d'])
  })

  it('sorts by likes or the newest, answers in their order, your new ones first', () => {
    const talk = readTalk([row(1), row(2, { likes: 3 }), row(3), row(4, { parent: 1, likes: 9 }), row(5, { parent: 1 })])!
    expect(threads(talk, 'top').map((c) => c.id)).toEqual([2, 1, 3])
    expect(threads(talk, 'new').map((c) => c.id)).toEqual([3, 2, 1])
    expect(threads(talk, 'top')[1].answers.map((c) => c.id)).toEqual([4, 5])
    expect(threads(talk, 'top', new Set([1, 3])).map((c) => c.id)).toEqual([3, 1, 2])
  })
})
