// When Messages and the bell shake (UnreadIcon.tsx). Once as you open Rookahead with something unread, and once when
// something new comes in. What you left unread shakes again only hours later, however many pages you open until then.

export type Shaker = 'messages' | 'bell'

/** The last time one shook: when (ms), and what was unread by then. */
export interface Shaken {
  at: number
  ids: string[]
}

/** The same unread things: this long before they shake again. */
export const AGAIN_MS = 4 * 3_600_000
/** Something new: at once, but this long after the last shake, so a friend's five messages in a row are one. */
export const APART_MS = 60_000

/** How long until it should shake (ms), or null with nothing unread. */
export function shakeIn(ids: string[], last: Shaken | null, now = Date.now()): number | null {
  if (!ids.length) return null
  // (A clock set back since.)
  if (!last || last.at > now) return 0
  const wait = ids.some((id) => !last.ids.includes(id)) ? APART_MS : AGAIN_MS
  return Math.max(0, last.at + wait - now)
}

const KEY = 'rookahead.shaken.v1'
const IDS_KEPT = 200

function read(): Partial<Record<Shaker, Shaken>> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return raw && typeof raw === 'object' ? raw : {}
  } catch {
    return {}
  }
}

export function lastShaken(which: Shaker): Shaken | null {
  const s = read()[which]
  return s && typeof s.at === 'number' && Array.isArray(s.ids) ? s : null
}

/** It shook, or you opened it. What was known stays known: a slow answer can come after the shake. */
export function keepShaken(which: Shaker, ids: string[], now = Date.now()): void {
  const known = lastShaken(which)?.ids.filter((id) => !ids.includes(id)) ?? []
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), [which]: { at: now, ids: [...ids, ...known].slice(0, IDS_KEPT) } }))
  } catch {
    // No room: it may shake again on the next page.
  }
}

/** Logged out: whose messages they were isn't kept. */
export function forgetShaken(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing was kept.
  }
}
