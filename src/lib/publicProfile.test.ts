import { describe, expect, it } from 'vitest'
import { isPublic, publicFrom, WEEK_MS } from './publicProfile'
import { playerName, playerView, routeFor } from './router'

describe('public profile addresses', () => {
  it('reads the username after the @', () => {
    expect(playerName('/@MelonLord-009')).toBe('MelonLord-009')
    expect(playerName('/%40melon_lord/')).toBe('melon_lord')
    expect(routeFor('/@melon')).toBe('player')
  })

  it('leaves anything that is not a username alone', () => {
    expect(playerName('/@ab')).toBeNull()
    expect(playerName('/@bad.name')).toBeNull()
    expect(playerName('/profile')).toBeNull()
    expect(routeFor('/@a/b')).toBe('home')
    expect(routeFor('/@melon/b')).toBe('home')
  })
})

describe('their pages', () => {
  it('has their games and friends', () => {
    expect([playerName('/@melon/games'), playerView('/@melon/games')]).toEqual(['melon', 'games'])
    expect(playerView('/%40melon/friends/')).toBe('friends')
    expect(playerView('/@melon')).toBe('front')
  })
})

describe('who can see it', () => {
  const now = Date.UTC(2026, 11, 21)
  it('is a week after being told, for an account from before', () => {
    expect(isPublic('untold', now)).toBe(false)
    expect(isPublic({ hidden: false, toldAt: now - WEEK_MS + 1000 }, now)).toBe(false)
    expect(isPublic({ hidden: false, toldAt: now - WEEK_MS }, now)).toBe(true)
    expect(publicFrom({ hidden: false, toldAt: now })).toBe(now + WEEK_MS)
  })

  it('is everyone for a new account, and nobody once it is private', () => {
    expect(isPublic({ hidden: false, toldAt: null }, now)).toBe(true)
    expect(isPublic({ hidden: true, toldAt: null }, now)).toBe(false)
    expect(isPublic(null, now)).toBe(false)
  })
})
