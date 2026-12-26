import { Chess, DEFAULT_POSITION } from 'chess.js'
import { ACCOUNTS_ENABLED, accountNow, client, subscribeAccount } from './account'
import { clockName, everAdded, resultFor, saveAdded, type AddedGame } from './addedGames'
import { setFriendAsks, startFriendGame } from './challenges'
import { timeText } from './clock'
import { endText, LIVE_STATUSES, sideToMove, type FriendClock, type GameStreamHandlers, type OnlineGame, type OnlineState, type Side } from './lichessPlay'
import { formatClock } from './pgn'
import { outcomeOf } from './playGame'
import { gameKey } from './reviewCache'
import { mainline, treeFromPgn, uciToMove, type PgnHeaders } from './tree'

// Casual games with a friend, played on Rookahead itself: nobody needs a Lichess account, and whoever opens a link needs
// no account at all. The database keeps the moves and the clocks (supabase/schema.sql, Friend games) and tells both boards
// of every change; a board asks again now and then too, for what a dropped connection missed.

/** A game as the database sends it. */
export interface FriendGame {
  id: string
  /** 'waiting' until somebody takes the other side, then Lichess's words for how a game stands. */
  status: string
  host: string | null
  hostAvatar: string | null
  /** The friend it's for; null for a link. */
  invited: string | null
  picked: Side | 'random'
  white: { name: string; avatar: string | null }
  black: { name: string; avatar: string | null }
  /** ms. */
  initial: number
  increment: number
  moves: string[]
  /** What was left on the mover's clock after each move, ms. */
  clocks: number[]
  wtime: number
  btime: number
  /** When the side to move began to think, by this device's clock. */
  at: number
  winner: Side | null
  draw: Side | null
  /** Who has asked for a rematch, and the game it became. */
  rematch: Side | null
  next: string | null
  startedAt: number
  /** Your side, when the answer is to you and you're playing (a change told to both boards doesn't say). */
  you: Side | null
}

/** The first move has this long, then the game's called off: whoever sent the link may be in another app. */
export const FIRST_MOVE_MS = 120_000
/** Asked again this often while changes come by themselves, and while they don't. */
const CHECK_MS = 7000
const CHECK_LOST_MS = 2000
const CHECK_OVER_MS = 20_000
/** An invite is open this long. */
export const OPEN_MS = 30 * 60_000

const side = (v: unknown): Side | null => (v === 'white' || v === 'black' ? v : null)
const text = (v: unknown) => (typeof v === 'string' && v ? v : null)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const player = (v: unknown) => {
  const p = (v ?? {}) as Record<string, unknown>
  return { name: text(p.name) ?? '', avatar: text(p.avatar) }
}

/** What the database sent, or null when it isn't a game. */
export function readGame(raw: unknown, now = Date.now()): FriendGame | null {
  const g = raw as Record<string, unknown> | null
  if (!g || typeof g !== 'object' || typeof g.id !== 'string' || typeof g.status !== 'string') return null
  return {
    id: g.id,
    status: g.status,
    host: text(g.host),
    hostAvatar: text(g.hostAvatar),
    invited: text(g.invited),
    picked: side(g.picked) ?? 'random',
    white: player(g.white),
    black: player(g.black),
    initial: num(g.initial),
    increment: num(g.increment),
    moves: typeof g.moves === 'string' && g.moves ? g.moves.split(' ') : [],
    clocks: Array.isArray(g.clocks) ? g.clocks.map(num) : [],
    wtime: num(g.wtime),
    btime: num(g.btime),
    at: now - num(g.spent),
    winner: side(g.winner),
    draw: side(g.draw),
    rematch: side(g.rematch),
    next: text(g.next),
    startedAt: num(g.started),
    you: side(g.you),
  }
}

/** "10 min", "10+5". */
export const clockOf = (g: Pick<FriendGame, 'initial' | 'increment'>) => timeText(`${g.initial / 60_000}+${g.increment / 1000}`)
export const isOver = (g: Pick<FriendGame, 'status'>) => g.status !== 'waiting' && !LIVE_STATUSES.has(g.status)

/** Whether `got` can't be news: from before what's known already. */
export const isOlder = (got: FriendGame, known: FriendGame | null) =>
  Boolean(known && (got.moves.length < known.moves.length || (isOver(known) && !isOver(got)) || (known.status !== 'waiting' && got.status === 'waiting') || (known.next && !got.next)))

export const GUEST = 'Guest'

/** The game as an online game's page has them. */
export function asOnline(g: FriendGame): OnlineGame {
  const p = (c: Side) => ({ name: g[c].name || 'Your friend', rating: null, title: null, avatarUrl: g[c].avatar, guest: g[c].name === GUEST })
  return { id: g.id, white: p('white'), black: p('black'), rated: false, initial: g.initial, increment: g.increment, createdAt: g.startedAt, state: stateOf(g) }
}

const stateOf = (g: FriendGame): OnlineState => ({ moves: g.moves, wtime: g.wtime, btime: g.btime, at: g.at, status: g.status, winner: g.winner, drawOffer: g.draw })

// ── A player without an account ──

const KEY_KEY = 'rookahead.guestKey'
let kept: string | null = null
/** What makes a side yours without an account: made up here, kept on this device. Null when there isn't one yet. */
function guestKey(make: boolean): string | null {
  try {
    kept ??= localStorage.getItem(KEY_KEY)
  } catch {
    // Storage blocked: it lasts until the page is left.
  }
  if (kept || !make) return kept
  kept = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('')
  try {
    localStorage.setItem(KEY_KEY, kept)
  } catch {
    // As above.
  }
  return kept
}

// ── Asking the database ──

type Answer = FriendGame | { error: string }
export const isError = (a: Answer): a is { error: string } => 'error' in a

/** `offline`: it couldn't be asked. `gone`: there's no such game, or it isn't yours. */
async function ask(fn: string, args: Record<string, unknown>): Promise<Answer> {
  try {
    const c = await client()
    const { data, error } = await c.rpc(fn, args)
    if (error) return { error: 'offline' }
    if (!data) return { error: 'gone' }
    if (typeof (data as { error?: unknown }).error === 'string') return data as { error: string }
    return readGame(data) ?? { error: 'offline' }
  } catch {
    return { error: 'offline' }
  }
}

export const friendGame = (id: string) => ask('friend_game', { code: id, key: guestKey(false) })
export const joinFriendGame = (id: string) => ask('join_friend_game', { code: id, key: accountNow().status === 'signed-in' ? null : guestKey(true) })
type Act = 'cancel' | 'decline' | 'abort' | 'resign' | 'draw' | 'nodraw' | 'rematch' | 'norematch' | 'void'
export const actOn = (id: string, act: Act) => ask('friend_game_act', { code: id, act, key: guestKey(false) })
/** Whether it was done. */
export const did = async (id: string, act: Act) => !isError(await actOn(id, act))

/** The sides with nothing but their king: they can't win on time. */
export function loneSides(fen: string): '' | Side | 'both' {
  const board = fen.split(' ')[0]
  const white = !/[PNBRQ]/.test(board)
  const black = !/[pnbrq]/.test(board)
  return white && black ? 'both' : white ? 'white' : black ? 'black' : ''
}

/** How the game ends with these moves, as the database takes it. */
export function endsWith(moves: string[]): 'mate' | 'stalemate' | 'draw' | null {
  const end = outcomeOf(DEFAULT_POSITION, moves)
  return !end ? null : end.reason === 'checkmate' ? 'mate' : end.reason === 'stalemate' ? 'stalemate' : 'draw'
}

const WHY: Record<string, string> = { over: 'the game is over', turn: 'it isn’t your turn', gone: 'this game isn’t yours' }
/** A move that couldn't be sent is sent again this often, this many times: counted by its place in the game, it's only taken once. */
const AGAIN_MS = 1200
const AGAIN_TIMES = 20
/** Sends your move, after `moves`. Null once it's in, else why not. */
export async function sendFriendMove(id: string, uci: string, moves: string[]): Promise<string | null> {
  const all = [...moves, uci]
  const chess = new Chess()
  for (const m of all) chess.move(uciToMove(m))
  const move = { code: id, ply: all.length, uci, ends: endsWith(all), lone: loneSides(chess.fen()), key: guestKey(false) }
  let a = await ask('play_friend_move', move)
  for (let i = 0; i < AGAIN_TIMES && isError(a) && a.error === 'offline'; i++) {
    await new Promise((r) => setTimeout(r, AGAIN_MS))
    a = await ask('play_friend_move', move)
  }
  return isError(a) ? (WHY[a.error] ?? 'no connection') : null
}

// ── Following a game ──

/**
 * Every change to a game, from now until `signal` stops it: `onGame` as it stands first, then each time it's different.
 * `onAlive` whenever the database has answered. Resolves with 404 when there's no such game.
 */
export async function watchFriendGame(id: string, onGame: (g: FriendGame) => void, signal: AbortSignal, onAlive?: () => void): Promise<number> {
  let known: FriendGame | null = null
  let connected = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let finish = (_: number) => {}
  const done = new Promise<number>((resolve) => (finish = resolve))
  const c = await client().catch(() => null)
  if (!c || signal.aborted) return 0

  const take = (g: FriendGame) => {
    if (signal.aborted || isOlder(g, known)) return
    // Which side is yours is only said when you ask.
    known = { ...g, you: g.you ?? known?.you ?? null }
    onGame(known)
    plan()
  }
  // The next time to ask: a clock runs out in the database only when somebody asks.
  const plan = () => {
    clearTimeout(timer)
    if (signal.aborted) return
    let wait = connected ? CHECK_MS : CHECK_LOST_MS
    if (known && isOver(known)) wait = CHECK_OVER_MS
    else if (known && known.status !== 'waiting') {
      const left = known.moves.length < 2 ? FIRST_MOVE_MS : sideToMove(known.moves) === 'white' ? known.wtime : known.btime
      const until = known.at + left - Date.now()
      if (until > -5000) wait = Math.min(wait, Math.max(400, until + 400))
    }
    timer = setTimeout(() => void look(), wait)
  }
  const look = async () => {
    clearTimeout(timer)
    const a = await friendGame(id)
    if (signal.aborted) return
    if (!isError(a)) {
      onAlive?.()
      take(a)
    } else if (a.error === 'gone') return finish(404)
    plan()
  }
  const channel = c
    .channel(`game:${id}`, { config: { private: true } })
    .on('broadcast', { event: 'game' }, ({ payload }) => {
      const g = readGame(payload)
      if (!g) return
      onAlive?.()
      take(g)
    })
    .subscribe((status) => {
      const was = connected
      connected = status === 'SUBSCRIBED'
      // What changed while it was opening, or down.
      if (connected && !was) void look()
    })
  signal.addEventListener('abort', () => finish(0), { once: true })
  void look()
  const end = await done
  clearTimeout(timer)
  void c.removeChannel(channel)
  return end
}

/** The game's page follows it as it does one on Lichess (lichessPlay.ts, followGame). Ends with the game. */
export async function followFriendGame(id: string, handlers: GameStreamHandlers, signal: AbortSignal): Promise<number> {
  const stop = new AbortController()
  const end = () => stop.abort()
  signal.addEventListener('abort', end, { once: true })
  let first = true
  let checked = 0
  const chess = new Chess()
  let voided = false
  const status = await watchFriendGame(
    id,
    (g) => {
      // Each new move is played through: the database takes any, so a tampered board could send one that isn't chess.
      for (const uci of g.moves.slice(checked)) {
        try {
          chess.move(uciToMove(uci))
          checked++
        } catch {
          if (!voided) void actOn(id, 'void')
          voided = true
          g = { ...g, moves: g.moves.slice(0, checked) }
          break
        }
      }
      if (first) {
        first = false
        handlers.onGame(asOnline(g))
      } else handlers.onState(stateOf(g))
      if (isOver(g)) end()
    },
    stop.signal,
    handlers.onAlive,
  )
  signal.removeEventListener('abort', end)
  return status || 200
}

// ── A finished one ──

/** How it ended, from your side: a draw says which kind, as nobody else's words are there to. */
export function friendEndText(state: OnlineState, you: Side): string {
  if (state.status === 'draw') {
    const end = outcomeOf(DEFAULT_POSITION, state.moves)
    return `Draw by ${end ? (end.reason === 'fifty-move rule' ? 'the fifty-move rule' : end.reason) : 'agreement'}`
  }
  if (state.status === 'outoftime' && !state.winner) return 'Draw by insufficient material'
  return endText(state, you)
}

const TERMINATION: Record<string, string> = { mate: 'checkmate', resign: 'resignation', outoftime: 'timeout' }

/** Its PGN: you as "You", as in every game played here, so your name is always the one you have now. */
export function friendPgn(g: FriendGame, you: Side): string {
  const chess = new Chess()
  const other = you === 'white' ? g.black.name : g.white.name
  const names = { white: you === 'white' ? 'You' : other, black: you === 'black' ? 'You' : other }
  const headers: PgnHeaders = {
    Event: 'Rookahead · Friend game',
    Site: 'https://rookahead.com',
    Date: new Date(g.startedAt).toISOString().slice(0, 10).replaceAll('-', '.'),
    White: names.white,
    Black: names.black,
    Result: resultOf(g) ?? '*',
    TimeControl: `${g.initial / 1000}+${g.increment / 1000}`,
  }
  if (isOver(g) && resultOf(g)) headers.Termination = g.winner ? `${names[g.winner]} won by ${TERMINATION[g.status] ?? g.status}` : friendEndText(stateOf(g), you).replace(/^Draw/, 'Game drawn')
  for (const [name, value] of Object.entries(headers)) chess.setHeader(name, value!)
  for (const [i, uci] of g.moves.entries()) {
    chess.move(uciToMove(uci))
    if (g.clocks[i] !== undefined) chess.setComment(`[%clk ${formatClock(g.clocks[i] / 1000)}]`)
  }
  return chess.pgn()
}

const resultOf = (g: FriendGame) => (!isOver(g) || g.status === 'aborted' || g.status === 'noStart' ? null : g.winner === 'white' ? '1-0' : g.winner === 'black' ? '0-1' : '1/2-1/2')

/** The game's place in My games: the same on each of your devices, so it's there once. */
const savedId = (id: string) => `friend-${id}`
export const isFriendGame = (id: string | undefined) => Boolean(id?.startsWith('friend-'))

/** Puts a finished one in My games. Its key there, or null when there's nothing to keep. */
export function saveFriendGame(g: FriendGame, you: Side): string | null {
  if (!resultOf(g) || g.moves.length < 2) return null
  const pgn = friendPgn(g, you)
  const { tree, headers } = treeFromPgn(pgn)
  const key = gameKey(headers, mainline(tree))
  const id = savedId(g.id)
  // Kept already, or removed since.
  if (everAdded(id)) return key
  const now = Date.now()
  const game: AddedGame = {
    id,
    key,
    pgn,
    color: you,
    opponent: (you === 'white' ? g.black : g.white).name,
    result: resultFor(g.winner ?? 'draw', you),
    time: clockName(`${g.initial / 1000}+${g.increment / 1000}`),
    playedAt: now,
    at: now,
  }
  saveAdded(game)
  return key
}

// ── Your invite, and the ones you get ──

export const gamePath = (id: string) => `/game/${id}`
export const gameUrl = (id: string) => location.origin + gamePath(id)
export const GAME_TEXT = 'Play me on Rookahead'

interface Waiting {
  /** Your invite nobody has taken yet. */
  game: FriendGame | null
  /** Why the last one came to nothing. */
  note: string | null
}

const WAIT_KEY = 'rookahead.friendWait'
let waiting: Waiting = { game: null, note: null }
let waitCtrl: AbortController | null = null
const listeners = new Set<() => void>()
const setWaiting = (next: Waiting) => {
  waiting = next
  listeners.forEach((l) => l())
}
export const waitingNow = () => waiting
export function subscribeWaiting(l: () => void) {
  listeners.add(l)
  return () => void listeners.delete(l)
}
const keepWaiting = (id: string | null) => {
  try {
    if (id) localStorage.setItem(WAIT_KEY, id)
    else localStorage.removeItem(WAIT_KEY)
  } catch {
    // Not kept past this visit.
  }
}

/** Waits for the other player, wherever in the app you go meanwhile: when they come, the game takes the board. */
function waitFor(g: FriendGame) {
  waitCtrl?.abort()
  const ctrl = new AbortController()
  waitCtrl = ctrl
  keepWaiting(g.id)
  setWaiting({ game: g, note: null })
  const stop = (note: string | null) => {
    ctrl.abort()
    if (waitCtrl === ctrl) waitCtrl = null
    keepWaiting(null)
    setWaiting({ game: null, note })
  }
  void watchFriendGame(
    g.id,
    (now) => {
      if (now.status === 'waiting') return
      const you = now.you ?? g.you
      if (now.status === 'started' && you) {
        stop(null)
        startFriendGame({ id: now.id, color: you, ours: true })
      } else if (now.status === 'declined') stop(`${g.invited ?? 'Your friend'} declined the challenge.`)
      // Closed after half an hour, or by you on another device.
      else stop(now.moves.length ? null : 'Nobody came. Send a new one when you’re ready.')
    },
    ctrl.signal,
  ).then((end) => end === 404 && !ctrl.signal.aborted && stop(null))
}

const NEW_ERROR: Record<string, string> = {
  busy: 'That’s a lot of games this hour. Try again later.',
  'not-friends': 'You two aren’t friends any more.',
  account: 'Log in to play a friend here.',
}

/** A new game for a friend by name, or for whoever opens its link. */
export async function inviteToGame(clock: FriendClock, color: Side | 'random', friend: string | null): Promise<void> {
  const a = await ask('new_friend_game', { clock, color, friend })
  if (isError(a)) return setWaiting({ game: null, note: NEW_ERROR[a.error] ?? 'Couldn’t make the game. Check your connection and try again.' })
  waitFor(a)
}

/** Your own link, opened on another device: that one waits too. */
export const waitAgain = (g: FriendGame) => waiting.game?.id === g.id || waitFor(g)

/** Calls it off. */
export function cancelInvite(): void {
  const g = waiting.game
  waitCtrl?.abort()
  waitCtrl = null
  keepWaiting(null)
  if (g || waiting.note) setWaiting({ game: null, note: null })
  if (g) void actOn(g.id, 'cancel')
}
export const clearNote = () => waiting.note && setWaiting({ ...waiting, note: null })

/** One left waiting when the page was closed is waited for again. */
async function resumeWaiting() {
  let id: string | null = null
  try {
    id = localStorage.getItem(WAIT_KEY)
  } catch {
    return
  }
  if (!id || waiting.game) return
  const a = await friendGame(id)
  if (waiting.game) return
  if (isError(a)) return a.error === 'gone' ? keepWaiting(null) : undefined
  // Taken while you were away: if it's still going, you're in it.
  if (a.status === 'waiting' && a.you) waitFor(a)
  else {
    keepWaiting(null)
    if (a.status === 'started' && a.you) startFriendGame({ id: a.id, color: a.you, ours: true })
  }
}

let me: string | null = null
let hangUp: (() => void) | null = null

async function refreshAsks() {
  const who = me
  try {
    const c = await client()
    const { data, error } = await c.rpc('my_friend_asks')
    if (error || me !== who) return
    const games = (Array.isArray(data) ? data : []).flatMap((r) => readGame(r) ?? [])
    setFriendAsks(games.map((g) => ({ id: g.id, from: g.host ?? '', rematchOf: null, clock: clockOf(g), rated: false, playable: true, ours: true })))
  } catch {
    // Offline: asked again on the way back.
  }
}

/** Listens for challenges to you while you're signed in and looking at the app. */
function update() {
  const { status, account } = accountNow()
  const id = status === 'signed-in' ? (account?.id ?? null) : null
  const want = id && document.visibilityState === 'visible' ? id : null
  if (id !== me) {
    me = id
    setFriendAsks([])
    if (id) void resumeWaiting()
  }
  if (!want) {
    hangUp?.()
    hangUp = null
    return
  }
  if (hangUp) return
  let open = true
  let close = () => {}
  hangUp = () => {
    open = false
    close()
  }
  void refreshAsks()
  void client().then((c) => {
    if (!open) return
    const channel = c
      .channel(`you:${id}`, { config: { private: true } })
      .on('broadcast', { event: 'asked' }, () => void refreshAsks())
      .subscribe((s) => s === 'SUBSCRIBED' && void refreshAsks())
    close = () => void c.removeChannel(channel)
  }, () => (hangUp = null))
}

let begun = false
/** Called once by the app. */
export function listenForFriendGames(): void {
  if (begun || !ACCOUNTS_ENABLED) return
  begun = true
  subscribeAccount(update)
  document.addEventListener('visibilitychange', update)
  update()
}
