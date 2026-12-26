import { describe, expect, it } from 'vitest'
import { readMine } from './badges'
import { readRoles, standing } from './contribute'

const mine = (o: object) => readMine({ badges: [], left: 5, days: 3, tester: null, invited: [], ...o })
const friend = (days: number) => ({ username: `f${days}`, avatar_url: null, days, at: '2026-12-20T10:00:00Z' })

describe('readRoles', () => {
  it('reads what the database says, and nothing else', () => {
    expect(readRoles({ jobs: ['crew', 'analyst', 'king', 'coach', 3], explained: 4 })).toEqual({ jobs: ['analyst', 'crew'], explained: 4 })
    expect(readRoles({ jobs: [], explained: 99 })).toEqual({ jobs: [], explained: 10 })
    expect(readRoles({ jobs: [], explained: 'x' })).toEqual({ jobs: [], explained: 0 })
    for (const raw of [null, undefined, 'x', {}, { jobs: 3 }]) expect(readRoles(raw)).toBeNull()
  })
})

describe('standing', () => {
  it('has nobody joined to begin with', () => {
    for (const job of ['analyst', 'tester', 'bug', 'designer', 'crew'] as const) expect(standing(job, null, null)).toMatchObject({ joined: false, earned: false, at: 0 })
  })

  it('counts towards each badge', () => {
    const roles = { jobs: ['analyst' as const, 'bug' as const], explained: 3 }
    expect(standing('analyst', roles, mine({}))).toMatchObject({ joined: true, at: 3, of: 10 })
    expect(standing('bug', roles, mine({}))).toMatchObject({ joined: true, at: 0, of: 1 })
    expect(standing('designer', roles, mine({}))).toMatchObject({ joined: false })
    expect(standing('crew', roles, mine({ invited: [friend(3), friend(1)] }))).toMatchObject({ joined: true, at: 1, of: 3 })
  })

  it('knows a tester who joined before there were jobs, and when the app has to be opened', () => {
    expect(standing('tester', null, mine({ tester: { day: null, open: true } }))).toMatchObject({ joined: true, at: 0, of: 14, waits: false })
    expect(standing('tester', null, mine({ tester: { day: 9, open: true } }))).toMatchObject({ joined: true, at: 9, waits: true })
  })

  it('is over with the badge', () => {
    expect(standing('designer', null, mine({ badges: [{ kind: 'designer', no: null }] }))).toMatchObject({ joined: true, earned: true })
  })
})
