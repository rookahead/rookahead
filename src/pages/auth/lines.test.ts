import { describe, expect, it } from 'vitest'
import { LATER, linesFor, type Moment, type Visit } from './lines'

const visit: Visit = { hour: 10, next: '/', games: false }
const MOMENTS: Moment[] = ['login', 'signup', 'wrong', 'exists', 'code', 'badcode', 'forgot', 'reset', 'newpass', 'name', 'trouble', 'away', 'loading']

describe('what Cassie says on the account page', () => {
  it('goes by the time of day', () => {
    expect(linesFor('login', visit, 0)[0]).toBe('Good morning! Ready to play?')
    expect(linesFor('login', { ...visit, hour: 19 }, 0)[0]).toBe('Good evening! Ready to play?')
    expect(linesFor('login', { ...visit, hour: 23 }, 0)[0]).toBe('Still up? One more game, then.')
    expect(linesFor('login', { ...visit, hour: 3 }, 0)[0]).toBe('Still up? One more game, then.')
  })

  it('knows who is back, unless the name would fill the bubble', () => {
    expect(linesFor('login', { ...visit, name: 'rookie' }, 1)[0]).toBe('Welcome back, rookie!')
    expect(linesFor('login', { ...visit, name: 'averyveryverylongname' }, 1)[0]).toBe('Welcome back! Ready for another game?')
  })

  it('starts with where you were headed, then the games here', () => {
    expect(linesFor('login', { ...visit, next: '/puzzles/rated' }, 3)[0]).toBe('Log in, then back to your puzzles.')
    expect(linesFor('signup', { ...visit, next: '/bootcamp', games: true }, 3).slice(0, 2)).toEqual(['Bootcamp needs an account. It’s free!', 'You’ve got games here. Let’s save them.'])
  })

  it('starts elsewhere from visit to visit, but a mistake always starts the same', () => {
    expect(new Set([0, 1, 2, 3, 4].map((seed) => linesFor('login', visit, seed)[0])).size).toBe(5)
    expect(linesFor('wrong', visit, 2)[0]).toBe('Hmm, that’s not it. Try again?')
  })

  it('keeps every line short enough for the bubble', () => {
    for (const moment of MOMENTS) for (const hour of [3, 8, 13, 19, 23]) for (const line of linesFor(moment, { ...visit, hour, name: 'fifteen_letters' }, 0)) expect(line.length, line).toBeLessThanOrEqual(48)
    for (const [line] of Object.values(LATER)) expect(line.length, line).toBeLessThanOrEqual(48)
  })
})
