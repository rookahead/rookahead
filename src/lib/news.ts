import { useEffect, useSyncExternalStore } from 'react'

// The bell's news: What's new and announcements, listed by the blog's build (scripts/build-blog.mjs, /blog/news.json). Which ones you've seen is kept on this device.

interface Item {
  id: string
  title: string
  /** YYYY-MM-DD. */
  date: string
}

/** A date on the What's new page. */
export interface Update extends Item {
  kind: 'new'
  href: string
}

/** Opens in a window: its paragraphs, and a page of the app to go to. */
export interface Announcement extends Item {
  kind: 'announcement'
  text: string[]
  link?: { label: string; to: string }
}

export type NewsItem = Update | Announcement

interface State {
  items: NewsItem[]
  /** The ids you've seen, or null before the bell was ever opened here. */
  seen: string[] | null
  failed: boolean
  loaded: boolean
}

const KEY = 'rookahead.news.v1'
/** Before the bell is first opened, only news this recent counts as new. */
const RECENT_MS = 14 * 86_400_000

function readSeen(): string[] | null {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string') : null
  } catch {
    return null
  }
}

export const newsTime = (item: NewsItem) => new Date(`${item.date}T12:00:00`).getTime()

/** The news without what you've turned off in the bell. */
export const newsOn = (items: NewsItem[], off: string[]) => items.filter((n) => !off.includes(n.kind === 'new' ? 'news' : 'announcements'))

/** The news you haven't seen. */
export function unseenNews(items: NewsItem[], seen: string[] | null, now = Date.now()): NewsItem[] {
  return items.filter((n) => (seen ? !seen.includes(n.id) : now - newsTime(n) < RECENT_MS))
}

let state: State = { items: [], seen: null, failed: false, loaded: false }
const listeners = new Set<() => void>()
const setState = (patch: Partial<State>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

let asking = false
/** Asked for once; again if it failed (offline). */
async function load(): Promise<void> {
  if (asking || state.loaded) return
  asking = true
  try {
    const r = await fetch('/blog/news.json')
    if (!r.ok) throw new Error(String(r.status))
    setState({ items: (await r.json()) as NewsItem[], seen: readSeen(), loaded: true, failed: false })
  } catch {
    setState({ failed: true })
  } finally {
    asking = false
  }
}

export function useNews(): State {
  useEffect(() => void load(), [])
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

/** The list was opened: everything in it is seen. */
export function markNewsSeen(): void {
  if (!state.loaded) return
  const seen = state.items.map((n) => n.id)
  if (state.seen && seen.every((id) => state.seen!.includes(id))) return
  setState({ seen })
  try {
    localStorage.setItem(KEY, JSON.stringify(seen))
  } catch {
    // Not kept; they count as new again next time.
  }
}
