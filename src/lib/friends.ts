import { useSyncExternalStore } from 'react'
import { accountNow, client, subscribeAccount } from './account'
import { dropChat, refreshChats } from './chat'

// Friends: you add someone by their Rookahead username, they accept, and you're friends until either of you
// removes it. Friends see each other's username, photo, Lichess username and when they last opened Rookahead,
// and can write to each other and send games (chat.ts). Everything goes through the database's own functions
// (supabase/schema.sql: request_friend, my_friends, block_player), so nobody reads another account's rows.

export interface Friend {
  /** The friendship (or request). */
  id: number
  userId: string
  username: string
  avatarUrl: string | null
  /** Their Lichess username, once you're friends and they've connected Lichess. */
  lichess: string | null
  status: 'pending' | 'accepted'
  /** A request to you (pending), rather than one you sent. */
  incoming: boolean
  since: number
  /** When they last opened Rookahead (friends only). */
  activeAt: number | null
  /** Their puzzle rating (friends only). */
  puzzles: number | null
}

export type RequestResult = 'sent' | 'accepted' | 'already' | 'self' | 'not-found' | 'blocked' | 'busy' | 'error'

interface State {
  friends: Friend[]
  /** Not asked yet (or signed out). */
  loaded: boolean
}

let state: State = { friends: [], loaded: false }
const listeners = new Set<() => void>()
const setState = (patch: Partial<State>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

const time = (v: unknown) => (typeof v === 'string' ? Date.parse(v) : NaN)

/** Asks the database for your friends and requests. */
export async function refreshFriends(): Promise<void> {
  if (accountNow().status !== 'signed-in') return setState({ friends: [], loaded: false })
  try {
    const c = await client()
    const f = await c.rpc('my_friends')
    if (f.error) return
    setState({
      loaded: true,
      friends: ((f.data ?? []) as Record<string, unknown>[]).map((r) => ({
        id: Number(r.id),
        userId: String(r.user_id),
        username: String(r.username),
        avatarUrl: (r.avatar_url as string | null) ?? null,
        lichess: (r.lichess as string | null) ?? null,
        status: r.status === 'accepted' ? 'accepted' : 'pending',
        incoming: r.incoming === true,
        since: time(r.since),
        activeAt: Number.isNaN(time(r.active_at)) ? null : time(r.active_at),
        puzzles: typeof r.puzzles === 'number' ? Math.round(r.puzzles) : null,
      })),
    })
  } catch {
    // Offline: keep what's shown.
  }
}

/** Kept up to date while the app is open: on sign-in, when the tab comes back, and every couple of minutes. */
let started = false
const POLL_MS = 120_000
function start() {
  if (started || typeof window === 'undefined') return
  started = true
  subscribeAccount(() => void refreshFriends())
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void refreshFriends())
  setInterval(() => document.visibilityState === 'visible' && void refreshFriends(), POLL_MS)
  void refreshFriends()
}

export function useFriends(): State {
  start()
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

/** Requests to you; none when you've turned them off in the bell (Settings.notifyOff). */
export const unseenCount = (s: State, off: string[] = []) => (off.includes('requests') ? 0 : s.friends.filter((f) => f.status === 'pending' && f.incoming).length)

export async function requestFriend(name: string): Promise<RequestResult> {
  try {
    const c = await client()
    const { data, error } = await c.rpc('request_friend', { name: name.trim().replace(/^@/, '') })
    if (error) return 'error'
    void refreshFriends()
    return (['sent', 'accepted', 'already', 'self', 'not-found', 'blocked', 'busy'] as const).find((r) => r === data) ?? 'error'
  } catch {
    return 'error'
  }
}

export async function acceptFriend(id: number): Promise<boolean> {
  try {
    const c = await client()
    const { error } = await c.from('friendships').update({ status: 'accepted' }).eq('id', id)
    void refreshFriends()
    return !error
  } catch {
    return false
  }
}

/** Declines a request, cancels yours, or ends a friendship. */
export async function removeFriend(id: number): Promise<boolean> {
  setState({ friends: state.friends.filter((f) => f.id !== id) })
  try {
    const c = await client()
    const { error } = await c.from('friendships').delete().eq('id', id)
    void refreshFriends()
    return !error
  } catch {
    return false
  }
}

/** Blocks someone: you're no longer friends, and neither can find, open, add or write to the other. */
export async function blockPlayer(name: string): Promise<boolean> {
  try {
    const c = await client()
    const { data, error } = await c.rpc('block_player', { name })
    if (error || data !== true) return false
    const same = (f: Friend) => f.username.toLowerCase() === name.toLowerCase()
    setState({ friends: state.friends.filter((f) => !same(f)) })
    dropChat(name)
    return true
  } catch {
    return false
  }
}

export interface Blocked {
  username: string
  avatarUrl: string | null
}

/** Who you've blocked; null when it couldn't be asked. */
export async function blockedPlayers(): Promise<Blocked[] | null> {
  try {
    const c = await client()
    const { data, error } = await c.rpc('my_blocks')
    return error ? null : ((data ?? []) as Record<string, unknown>[]).map((r) => ({ username: String(r.username), avatarUrl: (r.avatar_url as string | null) ?? null }))
  } catch {
    return null
  }
}

export async function unblockPlayer(name: string): Promise<boolean> {
  try {
    const c = await client()
    const { error } = await c.rpc('unblock_player', { name })
    return !error
  } catch {
    return false
  }
}

/** Sends a friend a game. Returns an error message, or null. */
export async function sendGame(to: Friend, game: { token: string; ply: number | null; title: string; note: string }): Promise<string | null> {
  try {
    const c = await client()
    const { error } = await c.from('shared_games').insert({ recipient: to.userId, token: game.token, ply: game.ply, title: game.title.slice(0, 120), note: game.note.trim().slice(0, 280) })
    if (error?.code === 'P0001') return 'You’ve sent a lot of games this hour. Try again later.'
    if (error?.code === '42501') return `You and ${to.username} aren’t friends any more.`
    if (error) return 'Couldn’t send it. Check your connection and try again.'
    void refreshChats()
    return null
  } catch {
    return 'Couldn’t send it. Check your connection and try again.'
  }
}

/** Puts your Lichess username on your account (or takes it off), so friends can challenge you there. */
export async function shareLichessName(name: string | null): Promise<void> {
  const id = accountNow().account?.id
  if (!id) return
  try {
    const c = await client()
    await c.from('profiles').update({ lichess: name }).eq('id', id)
  } catch {
    // Tried again next time the app opens.
  }
}

const RELATIVE = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

/** "2 hours ago"; under a minute, "Just now". */
export function agoText(at: number, now = Date.now()): string {
  const mins = Math.round((now - at) / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return RELATIVE.format(-mins, 'minute')
  const hours = Math.round(mins / 60)
  return hours < 24 ? RELATIVE.format(-hours, 'hour') : RELATIVE.format(-Math.round(hours / 24), 'day')
}

/** "Active 5 minutes ago", "Active yesterday". */
export function activeText(at: number | null, now = Date.now()): string {
  if (!at) return 'Not seen yet'
  const mins = Math.round((now - at) / 60000)
  if (mins < 15) return 'Active now'
  if (mins < 60) return `Active ${RELATIVE.format(-mins, 'minute')}`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `Active ${RELATIVE.format(-hours, 'hour')}`
  return `Active ${RELATIVE.format(-Math.round(hours / 24), 'day')}`
}
