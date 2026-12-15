import { describe, expect, it } from 'vitest'
import { levelAt, ranked, XP_A_DAY } from './xp'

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
