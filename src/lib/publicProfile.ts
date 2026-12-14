import { useSyncExternalStore } from 'react'
import { accountNow, client, subscribeAccount } from './account'
import { inApp } from './install'
import { NOTE_MAX } from './reports'

// Everyone's profile is public (rookahead.com/@you): an account is from the start, and one from before December 2026 a
// week after it was told. Settings → Privacy keeps yours private; your friends still see it. What others see is in
// playerPage.ts, and who may see it is decided by the database (supabase/schema.sql).

export type ReportReason = 'name' | 'photo' | 'other'

/** The address of a username's public profile, without the site. */
export const profilePath = (username: string) => `/@${username}`

/** How long after being told an account from before goes public. */
export const WEEK_MS = 7 * 86_400_000

/** Your profile's standing: 'untold' for an account from before that hasn't seen the note. */
export type Visibility = 'untold' | { hidden: boolean; /** When the note was shown; null for one public from the start, or by choice. */ toldAt: number | null }

/** When your profile is public from (0: always was); null while it's private, or untold. */
export const publicFrom = (v: Visibility | null): number | null => (!v || v === 'untold' || v.hidden ? null : v.toldAt === null ? 0 : v.toldAt + WEEK_MS)

/** Whether anyone can open your profile now. */
export const isPublic = (v: Visibility | null, now = Date.now()): boolean => (publicFrom(v) ?? Infinity) <= now

/** Yours: null while it isn't known (signed out, or not asked yet). */
let mine: Visibility | null = null
let asked: string | null = null
const listeners = new Set<() => void>()
const setMine = (v: Visibility | null) => {
  mine = v
  listeners.forEach((l) => l())
}

const read = (row: { told_at: string | null; hidden: boolean }): Visibility => ({ hidden: row.hidden, toldAt: row.told_at ? Date.parse(row.told_at) : null })

/** Who to ask for: a new account has no profile until it has its username. */
const myId = () => {
  const { status, account, username } = accountNow()
  return status === 'signed-in' && username ? account?.id : undefined
}

async function askMine(id: string) {
  asked = id
  try {
    const c = await client()
    const { data, error } = await c.from('public_profiles').select('told_at, hidden').eq('id', id).maybeSingle()
    if (error) throw error
    if (myId() === id) setMine(data ? read(data) : 'untold')
  } catch {
    // Not known yet: asked again next time the account changes.
    asked = null
  }
}

/** Yours, asking again when it isn't known (null: it couldn't be asked, or signed out). */
export async function myVisibility(): Promise<Visibility | null> {
  const id = myId()
  if (id && mine === null) await askMine(id)
  return mine
}

export function useVisibility(): Visibility | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      const check = () => {
        const id = myId()
        if (!id) {
          asked = null
          if (mine !== null) setMine(null)
        } else if (asked !== id) {
          // Another account's isn't yours.
          if (mine !== null) setMine(null)
          void askMine(id)
        }
      }
      check()
      const stop = subscribeAccount(check)
      return () => {
        listeners.delete(l)
        stop()
      }
    },
    () => mine,
  )
}

/** Keeps your profile private, or makes it public now. Returns an error message, or null. */
export async function setHidden(hidden: boolean): Promise<string | null> {
  const id = myId()
  if (!id) return 'Sign in first.'
  try {
    const c = await client()
    const { error } = await c.from('public_profiles').upsert({ id, hidden, told_at: null })
    if (error) return hidden ? 'Couldn’t make your profile private. Try again.' : 'Couldn’t make your profile public. Try again.'
    if (myId() === id) setMine({ hidden, toldAt: null })
    return null
  } catch {
    return 'Couldn’t reach Rookahead. Check your connection and try again.'
  }
}

/** Only the site itself starts anyone's week: a preview, or a copy being worked on, shows the note and leaves it there. */
const LIVE = () => inApp() || /^(www\.)?rookahead\.(com|pages\.dev)$/.test(location.hostname)

/** The note has been shown: your week begins (the database's clock). */
export async function startPublicWeek(): Promise<void> {
  const id = myId()
  if (!id || !LIVE()) return
  try {
    const c = await client()
    const { data, error } = await c.rpc('start_public_week')
    const row = Array.isArray(data) ? data[0] : null
    if (!error && row && myId() === id) setMine(read(row))
  } catch {
    // Offline: it's shown again next time, and starts then.
  }
}

/** Public profiles whose username starts with `q`, shortest first (eight at most); null when it couldn't ask. */
export async function searchProfiles(q: string): Promise<{ username: string; avatarUrl: string | null }[] | null> {
  try {
    const c = await client()
    const { data, error } = await c.rpc('search_public_profiles', { q })
    if (error || !Array.isArray(data)) return null
    return data.map((r: { username: string; avatar_url: string | null }) => ({ username: r.username, avatarUrl: r.avatar_url ?? null }))
  } catch {
    return null
  }
}

/** "Report this profile". Returns an error message, or null. */
export async function reportProfile(username: string, reason: ReportReason, note: string): Promise<string | null> {
  try {
    const c = await client()
    const { error } = await c.from('profile_reports').insert({ username, reason, note: note.trim().slice(0, NOTE_MAX) })
    if (error?.code === 'P0001') return 'Lots of reports are coming in right now. Please try again in a while.'
    return error ? 'Couldn’t send the report. Check your connection and try again.' : null
  } catch {
    return 'Couldn’t send the report. Check your connection and try again.'
  }
}
