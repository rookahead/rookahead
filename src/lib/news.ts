import { useEffect, useSyncExternalStore } from 'react'

// The bell's news: What's new and announcements, listed by the blog's build (scripts/build-blog.mjs, /blog/news.json). What you've read and cleared is kept on this device.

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
  /** The ids you've read (the news, and the bell's other rows by ids of their own), or null before the first. */
  seen: string[] | null
  /** The ids you've cleared from the bell. */
  cleared: string[]
  failed: boolean
  loaded: boolean
}

const KEY = 'rookahead.news.v1'
const CLEARED_KEY = 'rookahead.news.cleared.v1'
/** Left by the blog's What's new page as it's opened (scripts/build-blog.mjs): the ids it shows. */
const READ_KEY = 'rookahead.news.read.v1'
/** As many ids as are kept. */
const KEPT = 300
/** Before anything is read here, only news this recent counts as new. */
const RECENT_MS = 14 * 86_400_000

function readIds(key: string): string[] | null {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string') : null
  } catch {
    return null
  }
}

function keep(key: string, ids: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(ids))
  } catch {
    // Not kept; they count as new again next time.
  }
}

export const newsTime = (item: NewsItem) => new Date(`${item.date}T12:00:00`).getTime()

/** The news without what you've turned off in the bell. */
export const newsOn = (items: NewsItem[], off: string[]) => items.filter((n) => !off.includes(n.kind === 'new' ? 'news' : 'announcements'))

/** The news you haven't read. */
export function unseenNews(items: NewsItem[], seen: string[] | null, now = Date.now()): NewsItem[] {
  return items.filter((n) => (seen ? !seen.includes(n.id) : now - newsTime(n) < RECENT_MS))
}

let state: State = { items: [], seen: readIds(KEY), cleared: readIds(CLEARED_KEY) ?? [], failed: false, loaded: false }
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
    setState({ items: (await r.json()) as NewsItem[], loaded: true, failed: false })
    if (early.length) markRead(early.splice(0))
    readOnBlog()
  } catch {
    setState({ failed: true })
  } finally {
    asking = false
  }
}

/** What the blog's page has shown since is read. */
function readOnBlog() {
  const ids = readIds(READ_KEY)
  if (!ids || !state.loaded) return
  localStorage.removeItem(READ_KEY)
  markRead(ids)
}

let watching = false
/** Other tabs (and the blog, in one or in the app's frame) read and clear too; and Back from the blog finds the app as it was left. */
function watch() {
  if (watching) return
  watching = true
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) setState({ seen: readIds(KEY) })
    else if (e.key === CLEARED_KEY) setState({ cleared: readIds(CLEARED_KEY) ?? [] })
    else if (e.key === READ_KEY) readOnBlog()
  })
  window.addEventListener('pageshow', readOnBlog)
}

export function useNews(): State {
  useEffect(() => {
    watch()
    void load()
  }, [])
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

/** What's read so far: before the first, the news too old to count as new. */
const readSoFar = (now = Date.now()) => {
  const fresh = unseenNews(state.items, state.seen, now)
  return state.seen ?? state.items.filter((n) => !fresh.includes(n)).map((n) => n.id)
}

function setSeen(ids: string[]) {
  const seen = ids.slice(-KEPT)
  setState({ seen })
  keep(KEY, seen)
}

/** Read before the news came: kept until it has, as what's read so far can't be told without it. */
let early: string[] = []

/** Read: clicked in the bell, or all of them at once. */
export function markRead(ids: string[]): void {
  if (!state.seen && !state.loaded) {
    early.push(...ids)
    return
  }
  const seen = readSoFar()
  const more = ids.filter((id) => !seen.includes(id))
  if (more.length || !state.seen) setSeen([...seen, ...more])
}

export const markUnread = (ids: string[]): void => setSeen(readSoFar().filter((id) => !ids.includes(id)))

/** Opening What's new shows every change there, so all of it is read. */
export const markNewsRead = (): void => markRead(state.items.filter((n) => n.kind === 'new').map((n) => n.id))

/** Out of the bell for good. (What's new stays on the blog.) */
export function clearNews(ids: string[]): void {
  markRead(ids)
  const cleared = [...new Set([...state.cleared, ...ids])].slice(-KEPT)
  setState({ cleared })
  keep(CLEARED_KEY, cleared)
}
