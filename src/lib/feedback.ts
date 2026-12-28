// Feedback from the app (the Send feedback window, the Feedback page): a bug or an idea, with up to three screenshots.
// It needs an account, which reads its own back with our status and reply, and the bell tells it when either changes.
import { useEffect, useSyncExternalStore } from 'react'
import { accountNow, client, subscribeAccount } from './account'
import { navigate, puzzleTab, routeFor } from './router'

export type FeedbackKind = 'bug' | 'idea'
export type FeedbackStatus = 'sent' | 'read' | 'planned' | 'fixed' | 'done' | 'not-planned'

export interface Feedback {
  id: string
  kind: FeedbackKind
  what: string
  steps: string
  expected: string
  place: string
  /** Where its screenshots are kept (feedback/<id>/<n>.jpg). */
  shots: string[]
  at: number
  status: FeedbackStatus
  reply: string
  /** When our status or reply last changed. */
  answeredAt: number | null
}

export interface FeedbackDraft {
  kind: FeedbackKind
  what: string
  steps: string
  expected: string
  place: string
}

export const STATUS_LABEL: Record<FeedbackStatus, string> = { sent: 'Sent', read: 'Read', planned: 'Planned', fixed: 'Fixed', done: 'Done', 'not-planned': 'Not planned' }
export const MAX_SHOTS = 3
export const WHAT_MAX = 2000
export const EXPECTED_MAX = 500

/** The parts of the app a report can be about, for its Where. */
export const PLACES = ['Home', 'Play', 'Puzzles', 'Puzzles · Sprint', 'Puzzles · Daily', 'Game review', 'Analysis', 'Study', 'Profile', 'My games', 'Friends', 'Messages', 'Settings', 'Somewhere else'] as const

/** The Where a report starts with: the page you were on. */
export function placeOf(pathname: string): string {
  const route = routeFor(pathname)
  if (route === 'puzzles') {
    const tab = puzzleTab(pathname)
    return tab === 'sprint' ? 'Puzzles · Sprint' : tab === 'daily' ? 'Puzzles · Daily' : 'Puzzles'
  }
  if (route === 'games') return /games\/?$/.test(pathname) ? 'My games' : 'Profile'
  const named: Partial<Record<string, string>> = { home: 'Home', more: 'More', play: 'Play', analysis: 'Analysis', board: 'Analysis', bootcamp: 'Study', editor: 'Study', friends: 'Friends', players: 'Players', messages: 'Messages', settings: 'Settings', player: 'Profile' }
  return named[route] ?? 'Somewhere else'
}

/** A screenshot made small enough to send: a JPEG at most 1600px on its long side and under 1 MB. */
export async function shrinkShot(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file)
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  for (const quality of [0.85, 0.7, 0.55, 0.4]) {
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality))
    if (blob && blob.size < 1_000_000) return blob
  }
  throw new Error('too big')
}

/** The browser and screen, so a bug can be made to happen again. */
function clientInfo() {
  const ua = navigator.userAgent
  const browser = /Firefox\/(\d+)/.exec(ua)?.[0] ?? /Edg\/(\d+)/.exec(ua)?.[0] ?? /Chrome\/(\d+)/.exec(ua)?.[0] ?? /Version\/(\d+).*Safari/.exec(ua)?.[0] ?? 'other'
  const system = /Android|iPhone|iPad|Windows|Mac OS X|Linux|CrOS/.exec(ua)?.[0] ?? 'other'
  return {
    browser,
    system,
    screen: `${innerWidth}x${innerHeight}`,
    dpr: Math.round(devicePixelRatio * 100) / 100,
    theme: document.documentElement.dataset.theme ?? '',
    app: matchMedia('(display-mode: standalone)').matches,
  }
}

// What you've sent, from the database, kept here so the page opens with it.
const KEY = 'rookahead.feedback.v1'

interface State {
  items: Feedback[]
  /** Whose they are: an account's id, or 'guest' (who has none). */
  owner: string
  loaded: boolean
}

function load(): State {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as State | null
    if (kept && Array.isArray(kept.items) && typeof kept.owner === 'string') return { ...kept, loaded: false }
  } catch {
    // Unreadable: fetched again.
  }
  return { items: [], owner: 'guest', loaded: false }
}

let state = load()
const listeners = new Set<() => void>()
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
function set(next: State) {
  state = next
  try {
    localStorage.setItem(KEY, JSON.stringify({ items: next.items.slice(0, 100), owner: next.owner }))
  } catch {
    // Storage full: the list still shows this visit.
  }
  listeners.forEach((l) => l())
}

const ownerNow = () => accountNow().account?.id ?? 'guest'

interface Row {
  id: string
  kind: FeedbackKind
  what: string
  steps: string
  expected: string
  place: string
  shots: string[]
  created_at: string
  status: FeedbackStatus
  reply: string
  answered_at: string | null
}

const fromRow = (r: Row): Feedback => ({
  id: r.id,
  kind: r.kind,
  what: r.what,
  steps: r.steps,
  expected: r.expected,
  place: r.place,
  shots: r.shots,
  at: Date.parse(r.created_at),
  status: r.status,
  reply: r.reply,
  answeredAt: r.answered_at ? Date.parse(r.answered_at) : null,
})

let fetching: Promise<void> | null = null
/** An account's feedback, asked for again; a guest has none. */
export function refreshFeedback(): Promise<void> {
  const owner = ownerNow()
  if (owner === 'guest') {
    if (state.owner !== 'guest' || !state.loaded) set({ items: [], owner, loaded: true })
    return Promise.resolve()
  }
  fetching ??= (async () => {
    try {
      const c = await client()
      const { data, error } = await c.from('feedback').select('id, kind, what, steps, expected, place, shots, created_at, status, reply, answered_at').order('created_at', { ascending: false }).limit(100)
      if (!error && data && ownerNow() === owner) set({ items: (data as Row[]).map(fromRow), owner, loaded: true })
    } catch {
      // Offline: what's kept shows.
    } finally {
      fetching = null
    }
  })()
  return fetching
}

/** What you've sent, newest first; `loaded` once it's been asked for this visit. */
export function useMyFeedback(): State {
  const now = useSyncExternalStore(subscribe, () => state)
  const owner = useSyncExternalStore(subscribeAccount, ownerNow)
  useEffect(() => {
    void refreshFeedback()
    const again = () => document.visibilityState === 'visible' && void refreshFeedback()
    document.addEventListener('visibilitychange', again)
    return () => document.removeEventListener('visibilitychange', again)
  }, [owner])
  // Someone else's, kept from before a sign-out or a switch, never shows.
  return now.owner === owner ? now : { items: [], owner, loaded: false }
}

const SEND_FAILED = 'Couldn’t send it. Check your connection and try again.'

/** Sends a report and its screenshots. Returns an error message, or null. */
export async function sendFeedback(draft: FeedbackDraft, shots: Blob[]): Promise<string | null> {
  const owner = ownerNow()
  if (owner === 'guest') return 'Log in to send feedback.'
  const id = crypto.randomUUID()
  const paths = shots.slice(0, MAX_SHOTS).map((_, i) => `${id}/${i}.jpg`)
  try {
    const c = await client()
    // The screenshots first: the report names them.
    for (const [i, blob] of shots.slice(0, MAX_SHOTS).entries()) {
      const { error } = await c.storage.from('feedback').upload(paths[i], blob, { contentType: 'image/jpeg', upsert: false })
      if (error) return 'Couldn’t send a screenshot. Try a smaller one, or send it without.'
    }
    const row = {
      id,
      kind: draft.kind,
      what: draft.what.trim().slice(0, WHAT_MAX),
      steps: draft.kind === 'bug' ? draft.steps.trim().slice(0, WHAT_MAX) : '',
      expected: draft.expected.trim().slice(0, draft.kind === 'bug' ? EXPECTED_MAX : WHAT_MAX),
      place: draft.kind === 'bug' ? draft.place : '',
      path: location.pathname.slice(0, 190),
      shots: paths,
      client: clientInfo(),
      build: __BUILD__,
    }
    const { error } = await c.from('feedback').insert(row)
    if (error?.code === 'P0001') return 'Lots of feedback is coming in right now. Please try again in a while.'
    if (error) return SEND_FAILED
    const mine: Feedback = { ...row, at: Date.now(), status: 'sent', reply: '', answeredAt: null }
    set({ items: [mine, ...(state.owner === owner ? state.items : [])], owner, loaded: state.owner === owner && state.loaded })
    return null
  } catch {
    return SEND_FAILED
  }
}

/** Links to look at your screenshots for an hour, by where they're kept. */
export async function shotLinks(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length || ownerNow() === 'guest') return {}
  try {
    const c = await client()
    const { data } = await c.storage.from('feedback').createSignedUrls(paths, 3600)
    return Object.fromEntries((data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl]] : [])))
  } catch {
    return {}
  }
}

// The Send feedback window, opened from anywhere (the Settings menu, a phone's settings, the Feedback page), and what it opens on.
let open: { kind: FeedbackKind; nth: number } | null = null
let opened = 0
const openListeners = new Set<() => void>()
const tellOpen = () => openListeners.forEach((l) => l())
/** Opens it; a guest gets the Feedback page instead, which asks them to sign up or log in. */
export const openFeedback = (kind: FeedbackKind = 'bug') => {
  if (accountNow().status === 'guest') return navigate('/feedback')
  open = { kind, nth: ++opened }
  tellOpen()
}
/** Lets go of the one that has faded out, unless another was opened meanwhile. */
export const closeFeedback = (faded: typeof open) => {
  if (open !== faded) return
  open = null
  tellOpen()
}
export const useFeedbackOpen = () =>
  useSyncExternalStore(
    (l) => {
      openListeners.add(l)
      return () => openListeners.delete(l)
    },
    () => open,
  )

/** What the bell says when we've answered: by the status, or that there's a reply. */
export function answerTitle(f: Feedback): string {
  const what = f.kind === 'bug' ? 'Your bug report' : 'Your idea'
  if (f.status === 'fixed') return `${what} is fixed`
  if (f.status === 'done') return `${what} is done`
  if (f.status === 'planned') return `${what} is planned`
  if (f.reply) return `A reply to ${f.kind === 'bug' ? 'your bug report' : 'your idea'}`
  return `${what} was read`
}

/** The bell's id for an answer: a new one each time we answer again. */
export const answerId = (f: Feedback) => `feedback-${f.id}-${f.answeredAt}`
