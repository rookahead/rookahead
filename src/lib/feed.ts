import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { accountNow, client, useAccount } from './account'
import { number, obj, text } from './readSafe'
import { decodeSaved, type SharedGame } from './share'
import { readCard, type Card } from './yearPost'

// The feed (/feed, and Home's row of it): what people chose to share. The database says what's there for you
// (supabase/schema.sql, feed); each post is the game itself, with its review, so nothing else is asked for to show it.
// A milestone has no game, only its facts, and a card of someone's rewind only what it shows.

export type GameKind = 'legendary' | 'game' | 'cassie'
export type PostKind = GameKind | 'milestone' | 'rewind'
export type MileKind = 'rating' | 'xp' | 'streak' | 'wins' | 'legendary'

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
  /** A milestone's: the rating reached, the place in a week's XP, the days in a row, or how many games won or Legendary moves found. */
  what?: MileKind
  n?: number
  /** A place's: the week's XP. */
  xp?: number
  /** With a place or days in a row: their own level. */
  own?: number
}

/** Which part of its game a post shows: one move, a clip, or (neither) all of it. */
export interface Part {
  /** The one move; a Legendary post's is the Legendary one. */
  ply: number | null
  clip: [from: number, to: number] | null
}

/** Someone who liked a post. */
export interface Liker {
  username: string
  avatarUrl: string | null
}

interface Common extends Part {
  id: number
  username: string
  avatarUrl: string | null
  at: number
  /** Their own; none, and it's named for what it is (feedGame.ts, headline). */
  title: string
  say: string
  facts: Facts
  mine: boolean
  likes: number
  liked: boolean
  /** The latest three who liked it, yours first. */
  who: Liker[]
}
export interface GamePost extends Common {
  kind: GameKind
  /** The game, read from its token. */
  game: SharedGame
}
export interface MilePost extends Common {
  kind: 'milestone'
  game: null
}
/** A card of their year (lib/yearPost.ts). */
export interface RewindPost extends Common {
  kind: 'rewind'
  game: null
  card: Card
}
export type Post = GamePost | MilePost | RewindPost

export const TITLE_MAX = 60
export const SAY_MAX = 240
/** The most moves in a clip, each side's counted. */
export const CLIP_MAX = 8
/** How many come at a time (the database's). */
const PAGE = 20

const KINDS: PostKind[] = ['legendary', 'game', 'cassie', 'milestone', 'rewind']
const MILES: MileKind[] = ['rating', 'xp', 'streak', 'wins', 'legendary']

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
    what: MILES.find((w) => w === f.what),
    n: number(f.n, 1, 999999),
    xp: number(f.xp, 1, 9999),
    own: number(f.own, 1, 999),
  }
}

/** Who liked it, made safe. */
export const readLikers = (raw: unknown): Liker[] =>
  Array.isArray(raw) ? raw.map(obj).flatMap((p) => (typeof p.username === 'string' ? [{ username: p.username, avatarUrl: typeof p.avatar_url === 'string' ? p.avatar_url : null }] : [])) : []

/** The most faces a post has. */
const FACES = 3

/** What the database sent, made safe; the games aren't read yet. */
export function readPosts(raw: unknown): (Common & { kind: PostKind; token: string; card: Card | null })[] | null {
  const { posts } = obj(raw)
  if (!Array.isArray(posts)) return null
  return posts.map(obj).flatMap((p) => {
    const kind = KINDS.find((k) => k === p.kind)
    if (typeof p.id !== 'number' || typeof p.username !== 'string' || !kind) return []
    const facts = readFacts(p.facts)
    const ply = typeof p.ply === 'number' ? p.ply : null
    const card = kind === 'rewind' ? readCard(p.facts) : null
    if (kind === 'rewind' ? !card : kind === 'milestone' ? !facts.what || !facts.n : typeof p.token !== 'string' || (kind === 'legendary' && !ply)) return []
    return [
      {
        id: p.id,
        username: p.username,
        avatarUrl: typeof p.avatar_url === 'string' ? p.avatar_url : null,
        at: Date.parse(String(p.at)) || 0,
        kind,
        token: String(p.token),
        card,
        ply,
        clip: typeof p.starts === 'number' && typeof p.ends === 'number' ? ([p.starts, p.ends] as [number, number]) : null,
        title: text(p.title, TITLE_MAX) ?? '',
        say: text(p.say, SAY_MAX) ?? '',
        facts,
        mine: p.mine === true,
        likes: number(p.likes, 0, 1e9) ?? 0,
        liked: p.liked === true,
        who: readLikers(p.who).slice(0, FACES),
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
  /** What you've shared, by its key, with its post; null until it's known. */
  shared: Record<string, number> | null
  /** Your profile is public, so you may. */
  may: boolean
  /** The post you've just shared, for a moment: it comes in. */
  arrived: number | null
}

const EMPTY: State = { who: null, lists: {}, shared: null, may: false, arrived: null }
const ARRIVED_MS = 1500
let state = EMPTY

// What you've shared, from last time: so Home's card opens with the right ones, and a posted game says so at once.
const KEPT = 'rookahead.shared.v1'
function fromLast(who: string | null): Pick<State, 'shared' | 'may'> {
  try {
    const k = obj(JSON.parse(localStorage.getItem(KEPT) ?? 'null'))
    if (who && k.who === who) return { shared: obj(k.shared) as Record<string, number>, may: k.may === true }
  } catch {
    // Unreadable: it's asked for anyway.
  }
  return { shared: null, may: false }
}
function keep(who: string | null) {
  if (!who) return
  try {
    localStorage.setItem(KEPT, JSON.stringify({ who, shared: state.shared, may: state.may }))
  } catch {
    // Storage full: known once it's been asked for.
  }
}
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
  if (state.who !== who) set({ ...EMPTY, ...fromLast(who), who })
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
      const games = await Promise.all(rows.map((r) => (r.kind === 'milestone' || r.kind === 'rewind' ? null : decodeSaved(r.token))))
      // One that can't be read, or whose part isn't in it, isn't shown.
      got = rows.flatMap(({ kind, token: _, card, ...r }, i): Post[] => {
        const game = games[i]
        if (kind === 'milestone') return [{ ...r, kind, game: null }]
        if (kind === 'rewind') return card ? [{ ...r, kind, game: null, card }] : []
        return game && game.moves.length >= (r.ply ?? r.clip?.[1] ?? 1) ? [{ ...r, kind, game }] : []
      })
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
    shared: Object.fromEntries(Object.entries(obj(shared)).filter((e): e is [string, number] => typeof e[1] === 'number')),
    may: may === true,
  })
  keep(who)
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
  const before = useMemo(() => fromLast(who), [who])
  return { list: own ? s.lists[whose] : undefined, shared: own ? s.shared : before.shared, may: own && s.shared ? s.may : before.may, arrived: s.arrived }
}

/** Likes it, or takes that back: at once here, and put right if it couldn't be. */
export async function likePost(post: Post): Promise<void> {
  const liked = !post.liked
  const { username, avatarUrl } = accountNow()
  const others = post.who.filter((w) => w.username !== username)
  const who = liked && username ? [{ username, avatarUrl }, ...others].slice(0, FACES) : others
  change(post.id, (p) => ({ ...p, liked, likes: Math.max(0, p.likes + (liked ? 1 : -1)), who }))
  let likes: unknown = null
  try {
    const c = await client()
    const { data, error } = await c.rpc('like_post', { post: post.id, liked })
    if (!error) likes = data
  } catch {
    // Offline.
  }
  change(post.id, (p) => (typeof likes !== 'number' ? { ...p, liked: post.liked, likes: post.likes, who: post.who } : p.liked === liked ? { ...p, likes } : p))
}

/** Everyone who liked a post, you first and then the latest; null when it couldn't be had. */
export async function askLikers(post: number): Promise<Liker[] | null> {
  try {
    const { data, error } = await (await client()).rpc('post_likes', { post })
    return error || !Array.isArray(data) ? null : readLikers(data)
  } catch {
    return null
  }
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

export interface Sharing extends Part {
  kind: PostKind
  key: string
  /** The game; none for a milestone or a rewind's card. */
  token: string | null
  title: string
  say: string
  /** A rewind's: the card (yearPost.ts, packCard). */
  facts: Facts | Record<string, unknown>
}

const SAID: Record<string, string> = {
  private: 'Only a public profile can share here.',
  again: 'You’ve shared this already.',
  busy: 'That’s 10 today. Share more tomorrow.',
}

/** Shares it, and puts it at the top. Returns an error message, or null. */
export async function sharePost({ clip, facts, ...s }: Sharing): Promise<string | null> {
  try {
    const c = await client()
    const { data, error } = await c.rpc('share_post', { ...s, starts: clip?.[0] ?? null, ends: clip?.[1] ?? null, facts: JSON.parse(JSON.stringify(facts)) as object })
    const said = error ? '' : String(obj(data).said)
    if (said !== 'shared') return SAID[said] ?? 'That didn’t go. Try again.'
    const id = Number(obj(data).id)
    set({ arrived: id, shared: { ...state.shared, [s.key]: id } })
  } catch {
    return 'Couldn’t reach Rookahead. Check your connection and try again.'
  }
  await Promise.all([askFeed('everyone'), state.lists.friends && askFeed('friends')])
  setTimeout(() => set({ arrived: null }), ARRIVED_MS)
  return null
}
