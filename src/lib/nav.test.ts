import { describe, expect, it } from 'vitest'
import { changesTab, MORE, tabFor } from './nav'
import { routeFor } from './router'

describe('changesTab', () => {
  it('is any page to one of the phone bar\'s', () => {
    expect(changesTab('/', '/puzzles')).toBe(true)
    expect(changesTab('/more', '/feed')).toBe(true)
    expect(changesTab('/openings', '/')).toBe(true)
    expect(changesTab('/more', '/leaderboard')).toBe(true)
    expect(changesTab('/', '/', true)).toBe(false)
  })

  it('has Back between two tabs, but not out of a page a tab opened', () => {
    expect(changesTab('/puzzles', '/', true)).toBe(true)
    expect(changesTab('/openings', '/more', true)).toBe(false)
    expect(changesTab('/puzzles/rated', '/puzzles', true)).toBe(false)
  })

  it('leaves the pages inside a tab alone', () => {
    expect(changesTab('/', '/analysis')).toBe(false)
    expect(changesTab('/', '/play')).toBe(false)
    expect(changesTab('/more', '/openings')).toBe(false)
    expect(changesTab('/', '/profile')).toBe(false)
    expect(changesTab('/', '/games')).toBe(false)
    expect(changesTab('/feed', '/blog')).toBe(false)
  })
})

describe('tabFor', () => {
  const at = (path: string) => tabFor(routeFor(path))
  it('lights the feed and its other tabs on Feed, and what is yours on More', () => {
    expect(['/feed', '/leaderboard', '/blog'].map(at)).toEqual(['feed', 'feed', 'feed'])
    expect(['/games', '/profile', '/profile/games', '/profile/stats'].map(at)).toEqual(['more', 'more', 'more', 'more'])
    expect(at('/streak')).toBe('home')
    expect(at('/analysis')).toBeUndefined()
  })

  it('lights a tab on every page More opens', () => {
    for (const { path } of MORE.flatMap((g) => g.items)) if (path?.startsWith('/')) expect(at(path)).toBeDefined()
  })
})
