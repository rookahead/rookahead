import { describe, expect, it } from 'vitest'
import { earn, levelAt, NOTHING_YET, ranked, XP_A_DAY } from './xp'

describe('levelAt', () => {
  it('starts at 1 and takes 25 more each time', () => {
    expect(levelAt(0)).toEqual({ level: 1, into: 0, need: 100 })
    expect(levelAt(99)).toMatchObject({ level: 1, into: 99 })
    expect(levelAt(100)).toEqual({ level: 2, into: 0, need: 125 })
    expect(levelAt(1800)).toMatchObject({ level: 10, into: 0 })
    expect(levelAt(131_174).level).toBe(99)
    expect(levelAt(131_175).level).toBe(100)
  })

  it('takes a year of full days to reach 100', () => {
    expect(levelAt(XP_A_DAY * 365).level).toBe(100)
  })
})

describe('ranked', () => {
  const p = (name: string, week: number, month: number) => ({ name, xp: { total: 500, week, month } })
  const all = [p('a', 10, 90), p('b', 30, 30), p('c', 0, 60), p('d', 0, 0)]
  const names = (span: 'week' | 'month') => ranked(all, span).map(({ player, place }) => `${player.name}${place ?? '-'}`)

  it('goes by the week or the month, and gives no place for nothing', () => {
    expect(names('week')).toEqual(['b1', 'a2', 'c-', 'd-'])
    expect(names('month')).toEqual(['a1', 'c2', 'b3', 'd-'])
  })
})

describe('earn', () => {
  const all = (events: [string, string][]) => events.reduce((d, [event, detail]) => earn(d, event, detail).day, NOTHING_YET)
  const times = (n: number, event: string, detail = ''): [string, string][] => Array.from({ length: n }, () => [event, detail])

  it('gives each thing its XP', () => {
    const xp = (event: string, detail = '') => earn(NOTHING_YET, event, detail).xp
    expect([xp('review_done'), xp('puzzle_solved', 'rated'), xp('puzzle_solved', 'mistake'), xp('puzzle_solved', 'daily'), xp('puzzle_solved', 'sprint')]).toEqual([20, 10, 10, 20, 2])
    expect([xp('bot_game', 'win'), xp('bot_game', 'coach-win'), xp('online_game', 'rated-win'), xp('bot_game', 'loss'), xp('online_game', 'rated-draw')]).toEqual([20, 20, 20, 10, 10])
    expect([xp('puzzle_solved', 'again'), xp('explain'), xp('open')]).toEqual([0, 0, 0])
  })

  it('stops at each limit, and counts the daily puzzle once', () => {
    expect(earn(all(times(5, 'review_done')), 'review_done', '').xp).toBe(0)
    expect(earn(all(times(10, 'bot_game', 'loss')), 'bot_game', 'win').xp).toBe(0)
    expect(earn(all([['puzzle_solved', 'daily']]), 'puzzle_solved', 'daily').xp).toBe(0)
    // 148 so far: the last two only.
    expect(earn(all([...times(14, 'puzzle_solved', 'rated'), ...times(4, 'puzzle_solved', 'sprint')]), 'puzzle_solved', 'rated').xp).toBe(2)
  })
})
