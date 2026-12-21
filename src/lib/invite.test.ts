import { describe, expect, it } from 'vitest'
import { readInvite } from './invite'
import { titleFor } from './pageMeta'
import { inviterName, routeFor } from './router'

const DAY = 24 * 3_600_000

describe('readInvite', () => {
  it('keeps whose link it was for 30 days', () => {
    const raw = JSON.stringify({ by: 'a_friend', at: 0, opened: ['a_friend'] })
    expect(readInvite(raw, 29 * DAY)).toEqual({ by: 'a_friend', at: 0, opened: ['a_friend'] })
    expect(readInvite(raw, 31 * DAY)).toEqual({ by: null, at: 0, opened: ['a_friend'] })
  })

  it('starts empty, and after anything unreadable', () => {
    for (const raw of [null, '{', '7', '{"by":3,"opened":"x"}']) expect(readInvite(raw)).toEqual({ by: null, at: 0, opened: [] })
  })
})

describe("an invite's address", () => {
  it('says whose it is', () => {
    expect(inviterName('/join/a_friend')).toBe('a_friend')
    expect(inviterName('/join/a_friend/')).toBe('a_friend')
    for (const path of ['/join', '/join/', '/join/ab', '/join/a_friend/x', '/join/_a', '/join/a%20b']) expect(inviterName(path)).toBeNull()
    expect(routeFor('/join/a_friend')).toBe('join')
    expect(routeFor('/join')).toBe('home')
    expect(titleFor('/join/a_friend')).toBe('a_friend invited you · Rookahead')
  })
})
