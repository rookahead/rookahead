import { useEffect, useSyncExternalStore } from 'react'
import { accountNow, client, useAccount } from './account'
import { decodeSaved, type SharedGame } from './share'

// The feed (/feed, and Home's row of it): what people chose to share. The database says what's there for you
// (supabase/schema.sql, feed); each post is the game itself, with its review, so nothing else is asked for to show it.

export type PostKind = 'legendary' | 'game' | 'cassie'

/** The numbers under a post, each there when it was known as it was shared. */
export interface Facts {
  opening?: string
  /** The opponent's rating. */
  rating?: number
  /** Cassie's level. */
  level?: number
  accuracy?: number
  /** What the game did to their rating, and the speed it's for. */
  change?: number
  speed?: string
  /** The clock: "10 min". */
  time?: string
}

export interface Post {
  id: number
  username: string
  avatarUrl: string | null
  at: number
  kind: PostKind
  token: string
  /** The Legendary move's. */
  ply: number | null
  say: string
  facts: Facts
  mine: boolean
  likes: number
  liked: boolean
  /** The game, read from the token. */
  game: SharedGame
}

export const SAY_MAX = 120
/** How many come at a time (the database's). */
const PAGE = 20

const KINDS: PostKind[] = ['legendary', 'game', 'cassie']
const obj = (raw: unknown) => (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined)
const number = (v: unknown, min: number, max: number) => (typeof v === 'number' && v >= min && v <= max ? v : undefined)

/** What came with a post, made safe: it's whatever the poster's browser said. */
export function readFacts(raw: unknown): Facts {
  const f = obj(raw)
  return {
    opening: text(f.opening, 60),
    rating: number(f.rating, 1, 4000),
    level: number(f.level, 1, 8),
    accuracy: number(f.accuracy, 0, 100),
    change: number(f.change, -999, 999),
    speed: text(f.speed, 12),
    time: text(f.time, 12),
  }
}

/** What the database sent, made safe; the games aren't read yet. */
export function readPosts(raw: unknown): Omit<Post, 'game'>[] | null {
  const { posts } = obj(raw)
  if (!Array.isArray(posts)) return null
  return posts.map(obj).flatMap((p) => {
    const kind = KINDS.find((k) => k === p.kind)
    if (typeof p.id !== 'number' || typeof p.username !== 'string' || typeof p.token !== 'string' || !kind) return []
    const ply = typeof p.ply === 'number' ? p.ply : null
    if (kind === 'legendary' && !ply) return []
    return [
      {
        id: p.id,
        username: p.username,
        avatarUrl: typeof p.avatar_url === 'string' ? p.avatar_url : null,
        at: Date.parse(String(p.at)) || 0,
        kind,
        token: p.token,
        ply,
        say: text(p.say, SAY_MAX) ?? '',
        facts: readFacts(p.facts),
        mine: p.mine === true,
        likes: number(p.likes, 0, 1e9) ?? 0,
        liked: p.liked === true,
      },
    ]
  })
}

export type Whose = 'friends' | 'everyone'

interface List {
  posts: Post[]
  /** There are older ones. */
  more: boolean
}

interface State {
  /** Whose view of it this is: who you've blocked, and what you've liked, are in it. */
  who: string | null
  lists: Partial<Record<Whose, List | false>>
  /** The keys of what you've shared; null until it's known. */
  shared: string[] | null
  /** Your profile is public, so you may. */
  may: boolean
  /** The post you've just shared, for a moment: it comes in. */
  arrived: number | null
}

const EMPTY: State = { who: null, lists: {}, shared: null, may: false, arrived: null }
const ARRIVED_MS = 1500
let state = EMPTY
const listeners = new Set<() => void>()
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

/** Changes a post in both lists; null takes it out. */
const change = (id: number, how: (p: Post) => Post | null) =>
  set({
    lists: Object.fromEntries(
      Object.entries(state.lists).map(([w, l]) => [w, l && { ...l, posts: l.posts.flatMap((p) => (p.id === id ? (how(p) ?? []) : [p])) }]),
    ),
  })

const me = () => accountNow().account?.id ?? null
const asking = new Map<string, Promise<void>>()

/** Asks for the newest posts, or with `older` the ones after the last. */
export function askFeed(whose: Whose, older = false): Promise<void> {
  const who = me()
  const id = `${who}:${whose}:${older}`
  let p = asking.get(id)
  if (!p) {
    p = ask(who, whose, older).finally(() => asking.delete(id))
    asking.set(id, p)
  }
  return p
}

async function ask(who: string | null, whose: Whose, older: boolean) {
  if (state.who !== who) set({ ...EMPTY, who })
  const had = state.lists[whose] || null
  const last = older ? had?.posts.at(-1)?.id : undefined
  if (older && !last) return
  let got: Post[] | null = null
  let raw: unknown = null
  let count = 0
  try {
    const c = await client()
    const { data, error } = await c.rpc('feed', { friends_only: whose === 'friends', before: last ?? null })
    const rows = error ? null : readPosts(data)
    if (rows) {
      raw = data
      count = (obj(data).posts as unknown[]).length
      const games = await Promise.all(rows.map((r) => decodeSaved(r.token)))
      // One that can't be read, or whose move isn't in it, isn't shown.
      got = rows.flatMap((r, i) => (games[i] && games[i].moves.length >= (r.ply ?? 1) ? [{ ...r, game: games[i] }] : []))
    }
  } catch {
    // Offline: what was there stays.
  }
  if (state.who !== who) return
  if (!got) {
    if (!had) set({ lists: { ...state.lists, [whose]: false } })
    return
  }
  const { shared, may } = obj(raw)
  const now = state.lists[whose] || null
  const full = count === PAGE
  // Asked for again from the top: the older ones you'd got to stay under the newest.
  const kept = now && !older && full ? now.posts.filter((p) => p.id < (got.at(-1)?.id ?? 0)) : []
  const list: List = older && now ? { posts: [...now.posts, ...got.filter((g) => !now.posts.some((x) => x.id === g.id))], more: full } : { posts: [...got, ...kept], more: kept.length ? now!.more : full }
  set({
    lists: { ...state.lists, [whose]: list },
    shared: Array.isArray(shared) ? shared.filter((k): k is string => typeof k === 'string') : [],
    may: may === true,
  })
}

/** undefined: on its way; false: it couldn't be had. Asked for again each time it comes on screen. */
export function useFeed(whose: Whose, active = true) {
  const { status, account } = useAccount()
  const who = account?.id ?? null
  const s = useSyncExternalStore(subscribe, () => state)
  useEffect(() => {
    if (active && status !== 'loading') void askFeed(whose)
  }, [whose, active, status, who])
  const own = s.who === who
  return { list: own ? s.lists[whose] : undefined, shared: own ? s.shared : null, may: own && s.may, arrived: s.arrived }
}

/** Likes it, or takes that back: at once here, and put right if it couldn't be. */
export async function likePost(post: Post): Promise<void> {
  const liked = !post.liked
  change(post.id, (p) => ({ ...p, liked, likes: Math.max(0, p.likes + (liked ? 1 : -1)) }))
  let likes: unknown = null
  try {
    const c = await client()
    const { data, error } = await c.rpc('like_post', { post: post.id, liked })
    if (!error) likes = data
  } catch {
    // Offline.
  }
  change(post.id, (p) => (typeof likes !== 'number' ? { ...p, liked: post.liked, likes: post.likes } : p.liked === liked ? { ...p, likes } : p))
}

/** Takes down your own, or reports somebody else's: gone from your feed either way. Whether it worked. */
export async function dropPost(post: Post): Promise<boolean> {
  try {
    const c = await client()
    const { data, error } = await c.rpc(post.mine ? 'delete_post' : 'report_post', { post: post.id })
    if (error || data !== true) return false
    change(post.id, () => null)
    // Yours can be shared again.
    if (post.mine) void askFeed('everyone')
    return true
  } catch {
    return false
  }
}

export interface Sharing {
  kind: PostKind
  key: string
  token: string
  ply: number | null
  say: string
  facts: Facts
}

const SAID: Record<string, string> = {
  private: 'Only a public profile can share here.',
  again: 'You’ve shared this already.',
  busy: 'That’s 10 today. Share more tomorrow.',
}

/** Shares it, and puts it at the top. Returns an error message, or null. */
export async function sharePost(s: Sharing): Promise<string | null> {
  try {
    const c = await client()
    const { data, error } = await c.rpc('share_post', { ...s, facts: JSON.parse(JSON.stringify(s.facts)) as object })
    const said = error ? '' : String(obj(data).said)
    if (said !== 'shared') return SAID[said] ?? 'That didn’t go. Try again.'
    set({ arrived: Number(obj(data).id) })
  } catch {
    return 'Couldn’t reach Rookahead. Check your connection and try again.'
  }
  await Promise.all([askFeed('everyone'), state.lists.friends && askFeed('friends')])
  setTimeout(() => set({ arrived: null }), ARRIVED_MS)
  return null
}
