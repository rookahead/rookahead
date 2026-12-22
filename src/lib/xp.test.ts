import { describe, expect, it } from 'vitest'
import { dayLog, earn, levelAt, NOTHING_YET, ranked, readLog, XP_A_DAY, type XpKind } from './xp'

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

describe('dayLog', () => {
  it('has a row for each kind, and they add up to the day', () => {
    const { rows, xp } = dayLog({ visit: 3, puzzle: 4, daily: 2, review: 1, won: 1 })
    expect(rows.map((r) => [r.what, r.count, r.xp])).toEqual([
      ['Daily puzzle', null, 20],
      ['Puzzles solved', 4, 40],
      ['Game reviewed', 1, 20],
      ['Game won', 1, 20],
      ['Opened Rookahead', null, 10],
    ])
    expect(xp).toBe(110)
  })

  it('stops where the day does', () => {
    expect(dayLog({ review: 7 }).xp).toBe(100)
    expect(dayLog({ puzzle: 14, sprint: 30 }).rows.map((r) => r.xp)).toEqual([140, 10])
    expect(dayLog({ visit: 9, review: 50, puzzle: 50, daily: 1, won: 50, lost: 3 }).xp).toBe(XP_A_DAY)
  })

  it('agrees with what each thing earned as it was done', () => {
    const lines: [XpKind, string, string][] = [
      ['review', 'review_done', ''],
      ['puzzle', 'puzzle_solved', 'rated'],
      ['mistake', 'puzzle_solved', 'mistake'],
      ['daily', 'puzzle_solved', 'daily'],
      ['sprint', 'puzzle_solved', 'sprint'],
      ['won', 'online_game', 'rated-win'],
      ['drawn', 'bot_game', 'draw'],
      ['lost', 'bot_game', 'coach-loss'],
    ]
    let day = NOTHING_YET
    let sum = 0
    const counts: Partial<Record<XpKind, number>> = {}
    // A long day in a mixed order, checked at each step.
    for (let i = 0; i < 80; i++) {
      const [kind, event, detail] = lines[(i * 5 + (i >> 3)) % lines.length]
      const got = earn(day, event, detail)
      day = got.day
      sum += got.xp
      counts[kind] = (counts[kind] ?? 0) + 1
      expect(dayLog(counts).xp).toBe(sum)
    }
  })
})

describe('readLog', () => {
  it('puts the newest day first and drops what it does not know', () => {
    const log = readLog([
      { day: '2026-12-20', kind: 'review', n: 2 },
      { day: '2026-12-22', kind: 'visit', n: 1 },
      { day: '2026-12-22', kind: 'won', n: 1 },
      { day: '2026-12-21', kind: 'dance', n: 4 },
      { day: 'x', kind: 'won', n: 1 },
      null,
    ])
    expect(log?.map((d) => [d.day, d.xp])).toEqual([
      ['2026-12-22', 30],
      ['2026-12-20', 40],
    ])
    expect(readLog({})).toBeNull()
  })
})
