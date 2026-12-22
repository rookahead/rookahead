import { useEffect, useState } from 'react'
import { useAccount, client } from './account'
import { readBadges, type Badge } from './badges'
import type { Xp } from './xp'

// Everyone on Rookahead whose profile anyone may open (/leaderboard), and what they've earned. The database says who, with
// only what their profile shows already and their XP (supabase/schema.sql, players).

export interface ListedPlayer {
  username: string
  avatarUrl: string | null
  /** Their Lichess username, when they've connected one. */
  lichess: string | null
  joined: number
  /** Here today, or in the last week; null for longer ago. Never when. */
  active: 'today' | 'week' | null
  badges: Badge[]
  xp: Xp
  /** You, while your profile isn't public: nobody else gets your line. */
  hidden: boolean
}

const whole = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0)

/** What the database sent, made safe. */
export function readPlayers(raw: unknown): ListedPlayer[] | null {
  const { players } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  if (!Array.isArray(players)) return null
  return (players as (Record<string, unknown> | null)[]).flatMap((p) => {
    if (typeof p?.username !== 'string') return []
    const xp = (p.xp && typeof p.xp === 'object' ? p.xp : {}) as Record<string, unknown>
    return [
      {
        username: p.username,
        avatarUrl: typeof p.avatar_url === 'string' ? p.avatar_url : null,
        lichess: typeof p.lichess === 'string' ? p.lichess : null,
        joined: Date.parse(String(p.joined)),
        active: p.active === 'today' || p.active === 'week' ? p.active : null,
        badges: readBadges(p.badges),
        xp: { total: whole(xp.total), week: whole(xp.week), month: whole(xp.month) },
        hidden: p.hidden === true,
      },
    ]
  })
}

/** The last list, so coming back to the page doesn't start it over; whose it was, as who you've blocked isn't in yours. */
let last: { who: string | null; list: ListedPlayer[] } | null = null

async function ask(who: string | null): Promise<ListedPlayer[] | null> {
  try {
    const c = await client()
    const { data, error } = await c.rpc('players')
    const list = error ? null : readPlayers(data)
    if (list) last = { who, list }
    return list
  } catch {
    // Offline: what was there stays.
    return null
  }
}

/** undefined: asking; false: it couldn't be asked. */
export function usePlayers(): ListedPlayer[] | undefined | false {
  const { status, account } = useAccount()
  const who = account?.id ?? null
  const [got, setGot] = useState<{ who: string | null; list: ListedPlayer[] | false } | null>(last)
  useEffect(() => {
    if (status === 'loading') return
    let live = true
    void (async () => {
      const list = await ask(who)
      if (live) setGot(list ? { who, list } : last?.who === who ? last : { who, list: false })
    })()
    return () => {
      live = false
    }
  }, [status, who])
  return got && got.who === who ? got.list : undefined
}

const MINE_KEY = 'rookahead.xp'

/** All the XP you had when it was last asked, on this device. */
function savedXp(who: string | null): number | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(MINE_KEY) ?? 'null') as { id?: unknown; total?: unknown } | null
    return saved && who && saved.id === who ? whole(saved.total) : undefined
  } catch {
    return undefined
  }
}

/** All your XP, for your level: what it was last time at once, then as it stands. undefined: not known yet; null: there's none to show (a guest, no username yet, or it couldn't be asked). */
export function useMyXp(): number | null | undefined {
  const { status, username, account } = useAccount()
  const who = account?.id ?? null
  const [got, setGot] = useState<{ who: string; total: number | null } | null>(null)
  useEffect(() => {
    if (status !== 'signed-in' || !who || !username) return
    let live = true
    void (async () => {
      const list = await ask(who)
      const total = list?.find((p) => p.username.toLowerCase() === username.toLowerCase())?.xp.total ?? savedXp(who) ?? null
      try {
        if (total !== null) localStorage.setItem(MINE_KEY, JSON.stringify({ id: who, total }))
      } catch {
        // Storage blocked: asked for again next time.
      }
      if (live) setGot({ who, total })
    })()
    return () => {
      live = false
    }
  }, [status, who, username])
  if (status === 'guest') return null
  if (status === 'signed-in' && !username) return null
  return got && got.who === who ? got.total : savedXp(who)
}
