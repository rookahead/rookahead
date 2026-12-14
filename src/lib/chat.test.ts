import { describe, expect, it } from 'vitest'
import { chatTime, groupMessages, readMessages, unseenMessages, type Chat, type Message } from './chat'

const now = new Date(2026, 11, 14, 13, 0)
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime()
const say = (key: string, mine: boolean, when: number): Message => ({ key, mine, at: when, text: key })

describe('messages', () => {
  it('reads rows latest first into the order they were said, games among them', () => {
    const got = readMessages([
      { id: 5, mine: true, at: '2026-12-14T10:00:00Z', body: 'hi', token: null },
      { id: 5, mine: false, at: '2026-12-14T09:00:00Z', body: null, token: 'abc', ply: 12, title: 'A vs B', note: 'look' },
    ])
    expect(got.map((m) => m.key)).toEqual(['g5', 'm5'])
    expect(got[0].game).toEqual({ token: 'abc', ply: 12, title: 'A vs B', note: 'look' })
    expect(got[1]).toMatchObject({ mine: true, text: 'hi' })
    expect(got[1].game).toBeUndefined()
  })
  it('groups by who, by a pause, and by the day', () => {
    const g = groupMessages([say('a', false, at(13, 21)), say('b', true, at(14, 12, 30)), say('c', true, at(14, 12, 38)), say('d', true, at(14, 12, 55)), say('e', false, at(14, 12, 56))], now)
    expect(g.map((x) => x.items.map((m) => m.key).join(''))).toEqual(['a', 'bc', 'd', 'e'])
    expect(g.map((x) => x.day)).toEqual(['Yesterday', 'Today', undefined, undefined])
    expect(g[1].at).toBe(at(14, 12, 38))
  })
  it('splits one evening at midnight', () => {
    expect(groupMessages([say('a', true, at(13, 23, 58)), say('b', true, at(14, 0, 2))], now)).toHaveLength(2)
  })
  it('says when, shorter the longer ago', () => {
    expect(chatTime(at(14, 9, 5), now)).toMatch(/9[:.]05/)
    expect(chatTime(at(12, 9), now)).toBe('Sat')
    expect(chatTime(at(5, 9), now)).toBe('5 Dec')
  })
  it('counts what is new', () => {
    expect(unseenMessages([{ unseen: 2 }, { unseen: 0 }, { unseen: 1 }] as Chat[])).toBe(3)
  })
})
