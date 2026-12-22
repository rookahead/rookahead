import { useEffect, useState } from 'react'
import { useAccount, client } from './account'
import { readBadges, type Badge } from './badges'
import { sendUse } from './usage'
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

const asking = new Map<string | null, Promise<ListedPlayer[] | null>>()

/** The list as it stands, with what you've just done counted: that goes up to the log first. Asked for in two places at once (Home's level and its card), it's asked once. */
export function askPlayers(who: string | null): Promise<ListedPlayer[] | null> {
  let p = asking.get(who)
  if (!p) asking.set(who, (p = ask(who).finally(() => asking.delete(who))))
  return p
}

async function ask(who: string | null): Promise<ListedPlayer[] | null> {
  try {
    await sendUse()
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
export function usePlayers(active = true): ListedPlayer[] | undefined | false {
  const { status, account } = useAccount()
  const who = account?.id ?? null
  const [got, setGot] = useState<{ who: string | null; list: ListedPlayer[] | false } | null>(last)
  useEffect(() => {
    if (!active || status === 'loading') return
    let live = true
    void (async () => {
      const list = await askPlayers(who)
      if (live) setGot(list ? { who, list } : last?.who === who ? last : { who, list: false })
    })()
    return () => {
      live = false
    }
  }, [active, status, who])
  return got && got.who === who ? got.list : undefined
}
