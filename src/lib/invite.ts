import { useSyncExternalStore } from 'react'
import { ACCOUNTS_ENABLED, accountNow, client, subscribeAccount } from './account'
import { refreshFriends } from './friends'

// Bring your friends (/help): your link is /join/<username>. Whoever opens it (pages/Join.tsx) and makes an account within
// 30 days is noted as yours, and you're friends; the first link they opened is the one that counts. The database keeps who
// brought whom (supabase/schema.sql, accept_invite), and how often each link was opened, nothing about who opened it.

const KEY = 'rookahead.invite'
const KEPT_MS = 30 * 24 * 3_600_000
/** Whose links this browser has opened, so each open counts once. */
const OPENED_MAX = 50

/** Friends to bring for the badge, and the days each has to use Rookahead before they count. */
export const INVITE_FRIENDS = 3
export const INVITE_DAYS = 3

export interface KeptInvite {
  /** Whose link comes first, until you've joined. */
  by: string | null
  at: number
  opened: string[]
}

export function readInvite(raw: string | null, now = Date.now()): KeptInvite {
  try {
    const kept = JSON.parse(raw ?? 'null') as Partial<KeptInvite> | null
    const at = typeof kept?.at === 'number' ? kept.at : 0
    return {
      by: typeof kept?.by === 'string' && now - at < KEPT_MS ? kept.by : null,
      at,
      opened: Array.isArray(kept?.opened) ? kept.opened.filter((n) => typeof n === 'string') : [],
    }
  } catch {
    return { by: null, at: 0, opened: [] }
  }
}

function load(): KeptInvite {
  try {
    return readInvite(localStorage.getItem(KEY))
  } catch {
    return readInvite(null)
  }
}

function save(change: Partial<KeptInvite>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...load(), ...change }))
  } catch {
    // Storage blocked: the friend still joins, but isn't counted.
  }
}

export const invitePath = (name: string) => `/join/${name}`
export const inviteUrl = (name: string) => location.origin + invitePath(name)
export const INVITE_TEXT = 'Join me on Rookahead'

/** Someone's link was opened. The name as they write it, null when there's nobody by it, undefined when it couldn't be asked. */
export async function openInvite(name: string): Promise<string | null | undefined> {
  const { opened } = load()
  const first = !opened.includes(name.toLowerCase())
  // Noted before it's asked, so a page drawn twice counts once.
  if (first) save({ opened: [...opened, name.toLowerCase()].slice(-OPENED_MAX) })
  try {
    const c = await client()
    const { data, error } = await c.rpc('open_invite', { name, first })
    if (error) return undefined
    if (typeof data !== 'string') return null
    if (accountNow().status === 'guest' && !load().by) save({ by: data, at: Date.now() })
    return data
  } catch {
    return undefined
  }
}

let joining = false
const listeners = new Set<() => void>()
const setJoining = (now: boolean) => {
  joining = now
  listeners.forEach((l) => l())
}

/** Signed in with a link kept: says whose it was. The database only takes it from an account made today. */
async function check() {
  const { status, username } = accountNow()
  if (joining || status !== 'signed-in' || !username) return
  const { by } = load()
  if (!by) return
  setJoining(true)
  try {
    const c = await client()
    const { error } = await c.rpc('accept_invite', { name: by })
    if (!error) {
      save({ by: null })
      await refreshFriends()
    }
  } catch {
    // Offline: said again when the app next opens.
  }
  setJoining(false)
}

let started = false
export function followInvite(): void {
  if (started || !ACCOUNTS_ENABLED) return
  started = true
  subscribeAccount(() => void check())
  void check()
}

/** Your account is just being joined to whoever invited you. */
export const useJoining = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => joining,
  )
