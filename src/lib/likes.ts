import { useEffect, useSyncExternalStore } from 'react'
import { ACCOUNTS_ENABLED, accountNow, client, subscribeAccount } from './account'

// Who has liked your posts on the feed, for the bell: a row a post, however many liked it (supabase/schema.sql, my_likes).

export interface PostLikes {
  post: number
  /** How many, in the last month. */
  likes: number
  /** The latest. */
  at: number
  /** The latest whose name you may see: friends, and people with a public profile. */
  who: { username: string; avatarUrl: string | null } | null
}

/** What the database sent, made safe. */
export function readLikes(raw: unknown): PostLikes[] | null {
  if (!Array.isArray(raw)) return null
  return (raw as (Record<string, unknown> | null)[]).flatMap((r) => {
    const at = Date.parse(String(r?.at))
    if (typeof r?.post !== 'number' || typeof r.likes !== 'number' || r.likes < 1 || !Number.isFinite(at)) return []
    const who = r.who as Record<string, unknown> | null
    return [{ post: r.post, likes: r.likes, at, who: typeof who?.username === 'string' ? { username: who.username, avatarUrl: typeof who.avatar_url === 'string' ? who.avatar_url : null } : null }]
  })
}

/** One more like makes it a new row, unread again. */
export const likesId = (l: PostLikes) => `likes-${l.post}-${l.at}`

export function likesTitle({ likes, who }: PostLikes): string {
  if (!who) return likes === 1 ? 'Someone liked your post' : `${likes} people liked your post`
  return likes === 1 ? `${who.username} liked your post` : `${who.username} and ${likes - 1} ${likes === 2 ? 'other' : 'others'} liked your post`
}

const NONE: PostLikes[] = []
let mine: { id: string; list: PostLikes[] } | null = null
let askedAt = 0
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((l) => l())

const myId = () => {
  const { status, account, username } = accountNow()
  return status === 'signed-in' && username ? (account?.id ?? null) : null
}

async function ask(): Promise<void> {
  const id = myId()
  if (!id) return
  askedAt = Date.now()
  try {
    const { data, error } = await (await client()).rpc('my_likes')
    const list = error ? null : readLikes(data)
    if (!list || myId() !== id) return
    mine = { id, list }
    tell()
  } catch {
    // Offline: what was there stays.
  }
}

/** How often it's asked while the page is open and looked at. */
const EVERY_MS = 2 * 60_000

let started = false
function follow() {
  if (started || !ACCOUNTS_ENABLED) return
  started = true
  const check = () => {
    const id = myId()
    if (mine && mine.id !== id) {
      mine = null
      askedAt = 0
      tell()
    }
    if (id && !askedAt) void ask()
  }
  subscribeAccount(check)
  check()
  const again = () => document.visibilityState === 'visible' && Date.now() - askedAt > EVERY_MS - 1000 && void ask()
  document.addEventListener('visibilitychange', again)
  setInterval(again, EVERY_MS)
}

export function useMyLikes(): PostLikes[] {
  useEffect(follow, [])
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => mine?.list ?? NONE,
  )
}
