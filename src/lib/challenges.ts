import { useSyncExternalStore } from 'react'
import { actOn, isError, joinFriendGame } from './friendGame'
import type { Friend } from './friends'
import { acceptChallenge, declineChallenge, eventsHeldAnywhere, holdEvents, onEventsHeld, watchEvents, type IncomingChallenge, type StartedGame } from './lichessPlay'
import { navigate, type Opener } from './router'

// Challenges to you on Lichess, wherever you are in the app: the bell lists them, and Play shows the first. They come
// on your account's event stream, and Lichess keeps one of those at a time, so this one gives way to a search, a
// challenge of yours or an online game (holdEvents), in this tab or another, and only the tab you're looking at listens.
// Another device with the same connection (lichessAccount.ts) can take it too: those take it back at once, this one slowly.
// Friends' challenges to a game here come from our own database (friendGame.ts) and are listed first.

interface State {
  incoming: IncomingChallenge[]
  /** The one being answered. */
  answering: string | null
  /** The game of a challenge you accepted, until Play takes it. */
  started: StartedGame | null
}

let state: State = { incoming: [], answering: null, started: null }
const listeners = new Set<() => void>()
const setState = (patch: Partial<State>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

/** One tab listens at a time. */
const LISTEN_LOCK = 'rookahead.events.listen'
/** A stream that ended is opened again after this long, doubling while it keeps ending at once. */
const RETRY_MS = 3000
const RETRY_MAX_MS = 120_000
/** Lichess sends the challenges still open as the stream opens: one not sent by now is gone. */
const RESENT_MS = 4000

/** An accepted challenge's game is on its way; after this long without it, its row goes. */
const START_MS = 8000

let accepted: string | null = null
/** What it was accepted from: its game grows out of that. */
let opener: Opener = {}
let linked = false
let listening: AbortController | null = null

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms)
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(t)
        resolve()
      },
      { once: true },
    )
  })

const drop = (id: string) => setState({ incoming: state.incoming.filter((c) => c.id !== id) })

/** Friends' challenges to a game here. */
let ours: IncomingChallenge[] = []
/** The list with Lichess's changed. While you play or search, nobody's shows. */
const withLichess = (list: IncomingChallenge[]) => [...(holdEvents.held() ? [] : ours), ...list.filter((c) => !c.ours)]
export function setFriendAsks(list: IncomingChallenge[]): void {
  if (!list.length && !ours.length) return
  ours = list
  setState({ incoming: withLichess(state.incoming) })
}

/** A game here is on: Play takes it, out of what it was opened from. */
export function startFriendGame(g: StartedGame, { from, gone }: Opener = {}): void {
  const begin = () => {
    setState({ started: g, answering: null })
    gone?.()
  }
  if (/^\/play(\/|$)/.test(location.pathname)) begin()
  else navigate('/play/friend', { from, gone: begin })
}

async function listen(signal: AbortSignal): Promise<void> {
  let wait = RETRY_MS
  // Not at once: a search or a game that starts as the page opens comes first.
  await sleep(1500, signal)
  while (!signal.aborted) {
    // Another tab is searching or playing: opening a stream here would close its own.
    if (await eventsHeldAnywhere()) {
      await sleep(5000, signal)
      continue
    }
    if (signal.aborted) return
    const opened = Date.now()
    const sent = new Set<string>()
    const prune = setTimeout(() => setState({ incoming: withLichess(state.incoming.filter((c) => sent.has(c.id))) }), RESENT_MS)
    const status = await watchEvents(
      {
        onGameStart: (g) => {
          if (g.id !== accepted) return drop(g.id)
          const { from, gone } = opener
          accepted = null
          opener = {}
          // Play takes it from there.
          const begin = () => {
            drop(g.id)
            setState({ started: g, answering: null })
            gone?.()
          }
          if (/^\/play(\/|$)/.test(location.pathname)) begin()
          else navigate('/play/friend', { from, gone: begin })
        },
        onChallenge: (c) => {
          sent.add(c.id)
          if (!state.incoming.some((x) => x.id === c.id)) setState({ incoming: [...state.incoming, c] })
        },
        onChallengeGone: drop,
      },
      signal,
    ).catch(() => 0)
    clearTimeout(prune)
    if (signal.aborted || status === 401 || status === 403) return
    wait = Date.now() - opened > 30_000 ? RETRY_MS : Math.min(wait * 2, RETRY_MAX_MS)
    // An accepted challenge's game is told again as the stream opens, so that one isn't kept waiting.
    await sleep(status === 429 ? Math.max(wait, 60_000) : accepted ? 1000 : wait, signal)
  }
}

/** Starts or stops listening, as things stand. */
function update(): void {
  const want = linked && document.visibilityState === 'visible' && !holdEvents.held() && Boolean(navigator.locks)
  if (!want) {
    listening?.abort()
    listening = null
    return
  }
  if (listening) return
  const ctrl = new AbortController()
  listening = ctrl
  navigator.locks.request(LISTEN_LOCK, { signal: ctrl.signal }, () => listen(ctrl.signal)).catch(() => {})
}

let begun = false
/** Called by the app with whether your Lichess account is connected and can play. */
export function listenForChallenges(canPlay: boolean): void {
  linked = canPlay
  if (!canPlay) setState({ incoming: withLichess([]), answering: null })
  if (!begun) {
    begun = true
    document.addEventListener('visibilitychange', update)
    onEventsHeld(() => {
      // Playing or searching: they're asked for again afterwards.
      setState(holdEvents.held() ? { incoming: [], answering: null } : { incoming: withLichess(state.incoming) })
      update()
    })
  }
  update()
}

export function useChallenges(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

/** Accepts or declines one. Accepted, it stays until its game comes as `started`. False when Lichess said no: it's gone. */
export async function answerChallenge(id: string, yes: boolean, from: Opener = {}): Promise<boolean> {
  if (state.answering) return false
  setState({ answering: id })
  if (state.incoming.find((c) => c.id === id)?.ours) {
    const a = yes ? await joinFriendGame(id) : await actOn(id, 'decline')
    ours = ours.filter((c) => c.id !== id)
    drop(id)
    if (yes && !isError(a) && a.you) startFriendGame({ id, color: a.you, ours: true }, from)
    else setState({ answering: null })
    return !isError(a)
  }
  if (yes) {
    accepted = id
    opener = from
  }
  const ok = yes ? await acceptChallenge(id) : await declineChallenge(id)
  const done = () => {
    if (state.answering === id) setState({ answering: null })
    drop(id)
  }
  if (!ok && accepted === id) accepted = null
  if (ok && accepted === id) setTimeout(done, START_MS)
  else done()
  return ok
}

/** Who it's from: a friend by their name here, anyone else by their Lichess one. */
export const challengerName = (c: IncomingChallenge, friends: Friend[]) => (c.ours ? c.from : (friends.find((f) => f.status === 'accepted' && f.lichess?.toLowerCase() === c.from.toLowerCase())?.username ?? c.from))

/** Play has taken the game. */
export const takeStarted = () => setState({ started: null })
