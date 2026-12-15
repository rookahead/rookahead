import { useEffect, useState } from 'react'
import { useAccount, client } from './account'
import { readBadges, useMyBadges, type Badge } from './badges'
import type { PlayerFriend } from './playerPage'

// Everyone on Rookahead whose profile anyone may open (/players). The database says who, with only what their profile
// shows already (supabase/schema.sql, players).

export interface ListedPlayer extends PlayerFriend {
  joined: number
  /** Here today, or in the last week; null for longer ago. Never when. */
  active: 'today' | 'week' | null
  badges: Badge[]
}

export interface PlayerList {
  players: ListedPlayer[]
  /** How many founding members there's still room for. */
  left: number
}

/** What the database sent, made safe. */
export function readPlayers(raw: unknown): PlayerList | null {
  const { players, left } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  if (!Array.isArray(players)) return null
  return {
    left: typeof left === 'number' ? Math.max(0, left) : 0,
    players: (players as (Record<string, unknown> | null)[]).flatMap((p) => {
      if (typeof p?.username !== 'string') return []
      return [
        {
          username: p.username,
          avatarUrl: typeof p.avatar_url === 'string' ? p.avatar_url : null,
          lichess: typeof p.lichess === 'string' ? p.lichess : null,
          rating: typeof p.puzzles === 'number' && Number.isFinite(p.puzzles) ? { icon: 'puzzles' as const, value: Math.round(p.puzzles) } : null,
          joined: Date.parse(String(p.joined)),
          active: p.active === 'today' || p.active === 'week' ? p.active : null,
          badges: readBadges(p.badges),
        },
      ]
    }),
  }
}

/** The last list, so coming back to the page doesn't start it over; whose it was, as who you've blocked isn't in yours. */
let last: { who: string | null; list: PlayerList } | null = null

/** undefined: asking; false: it couldn't be asked. */
export function usePlayers(): PlayerList | undefined | false {
  const { status, account } = useAccount()
  const who = account?.id ?? null
  // One claimed is in the list too, and takes one of those left.
  const had = useMyBadges()?.badges.length ?? 0
  const [got, setGot] = useState<{ who: string | null; list: PlayerList | false } | null>(last)
  useEffect(() => {
    if (status === 'loading') return
    let live = true
    void (async () => {
      let list: PlayerList | null = null
      try {
        const c = await client()
        const { data, error } = await c.rpc('players')
        if (!error) list = readPlayers(data)
      } catch {
        // Offline: what was there stays.
      }
      if (list) last = { who, list }
      if (live) setGot(list ? { who, list } : last?.who === who ? last : { who, list: false })
    })()
    return () => {
      live = false
    }
  }, [status, who, had])
  return got && got.who === who ? got.list : undefined
}
