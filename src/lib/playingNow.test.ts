import { describe, expect, it } from 'vitest'
import { presenceOf, readStatus } from './playingNow'

describe('who is playing', () => {
  const on = readStatus([
    { id: 'anna', online: true, playing: { id: 'abcd1234', clock: '10+0' } },
    { id: 'ben', online: true },
    { id: 'cleo' },
    { nonsense: 1 },
  ])
  it('reads the game and its speed', () => {
    expect(on.anna.game).toEqual({ id: 'abcd1234', speed: 'rapid' })
    expect(Object.keys(on)).toEqual(['anna', 'ben', 'cleo'])
    expect(readStatus('busy')).toEqual({})
  })
  it('says the most there is to say', () => {
    expect(presenceOf({ lichess: 'Anna', activeAt: null }, on)).toMatchObject({ text: 'Playing rapid', here: true })
    expect(presenceOf({ lichess: 'Ben', activeAt: null }, on)).toEqual({ text: 'Active now', here: true, game: null })
    expect(presenceOf({ lichess: null, activeAt: Date.now() - 3 * 3_600_000 }, on)).toMatchObject({ text: 'Active 3 hours ago', here: false })
  })
})
