import { describe, expect, it } from 'vitest'
import { tabSlide } from './nav'

describe('tabSlide', () => {
  it('slides towards the tab you go to', () => {
    expect(tabSlide('/', '/puzzles')).toBe('forward')
    expect(tabSlide('/profile', '/feed')).toBe('back')
    expect(tabSlide('/', '/feed')).toBe('forward')
  })

  it('has the feed, the leaderboard and the blog as one tab', () => {
    expect(tabSlide('/leaderboard', '/')).toBe('back')
    expect(tabSlide('/blog', '/profile')).toBe('forward')
    expect(tabSlide('/feed', '/blog')).toBeNull()
    expect(tabSlide('/blog/whats-new', '/')).toBeNull()
  })

  it('leaves everything that is not one tab to another alone', () => {
    expect(tabSlide('/', '/analysis')).toBeNull()
    expect(tabSlide('/legendary', '/')).toBeNull()
    expect(tabSlide('/puzzles/rated', '/puzzles')).toBeNull()
    expect(tabSlide('/games', '/games')).toBeNull()
    expect(tabSlide('/profile', '/profile/games')).toBeNull()
    expect(tabSlide('/profile/friends', '/')).toBeNull()
  })
})
