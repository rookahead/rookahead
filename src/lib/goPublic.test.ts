import { beforeEach, expect, it, vi } from 'vitest'

const sent: Record<string, unknown>[] = []
let id = 'me'
vi.mock('./account', () => ({
  accountNow: () => ({ status: 'signed-in', account: { id } }),
  subscribeAccount: () => () => {},
  client: async () => ({ from: () => ({ upsert: async (row: Record<string, unknown>) => (sent.push(row), { error: null }) }) }),
}))
import { keepPublicStats, setPublic, type PublicStats } from './publicProfile'

const stats: PublicStats = { online: [{ label: 'Bullet', rating: 1702, games: 409 }], puzzles: { rating: 1900, solved: 312 }, games: 1018, reviewed: 44, legendary: 6 }

beforeEach(() => {
  sent.length = 0
  id = 'me'
  const kept = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) })
})

it('goes public with the numbers the profile last had', async () => {
  keepPublicStats(stats)
  expect(await setPublic(true)).toBeNull()
  expect(sent[0]).toMatchObject({ id: 'me', stats })
})

it('never sends another account’s numbers', async () => {
  keepPublicStats(stats)
  id = 'someone else'
  await setPublic(true)
  expect(sent[0]).toMatchObject({ id: 'someone else', stats: {} })
})
