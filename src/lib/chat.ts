// Messages between friends. A chat is what the two of you wrote and the games you sent each other. Everything goes
// through the database's own functions (supabase/schema.sql: my_chats, my_thread, send_message, read_chat), which let
// only friends write and hide a chat while one has blocked the other. While you're looking at the app, new ones arrive
// as they're sent.
import { useEffect, useSyncExternalStore } from 'react'
import { accountNow, client, subscribeAccount, useAccount } from './account'
import { dayLabel } from './myGames'
import { SITE } from './pageMeta'

export const MESSAGE_MAX = 1000

/** Rookahead's own messages (rookahead_says in the schema): read like a chat; what's written back is feedback.
 *  Nobody can take the name. */
export const ROOKAHEAD = 'Rookahead'
export const isRookahead = (name: string) => name.toLowerCase() === 'rookahead'

export interface Chat {
  username: string
  avatarUrl: string | null
  lichess: string | null
  /** Still friends: otherwise it can only be read. */
  friends: boolean
  activeAt: number | null
  /** The last thing said: when, what (a game's title, for a game), and by whom. */
  at: number
  text: string
  game: boolean
  mine: boolean
  unseen: number
}

export interface SentGame {
  /** A share-link token: the game, with its review when it had one. */
  token: string
  ply: number | null
  title: string
  note: string
}

export interface Message {
  key: string
  mine: boolean
  at: number
  text: string
  game?: SentGame
  /** Yours, on its way or not gone. */
  state?: 'sending' | 'failed'
}

export interface Thread {
  /** Oldest first. */
  messages: Message[]
  /** Yours that the database hasn't given back yet. */
  pending: Message[]
  /** There are earlier ones. */
  more: boolean
  loaded: boolean
  failed: boolean
}

interface State {
  chats: Chat[]
  loaded: boolean
  threads: Record<string, Thread>
}

const PAGE = 50
const NONE: State = { chats: [], loaded: false, threads: {} }
const NO_THREAD: Thread = { messages: [], pending: [], more: false, loaded: false, failed: false }

let state = NONE
const listeners = new Set<() => void>()
const setState = (patch: Partial<State>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}
const keyOf = (name: string) => name.toLowerCase()
const threadOf = (name: string) => state.threads[keyOf(name)] ?? NO_THREAD
const setThread = (name: string, patch: Partial<Thread>) => setState({ threads: { ...state.threads, [keyOf(name)]: { ...threadOf(name), ...patch } } })

type Row = Record<string, unknown>
const time = (v: unknown) => (typeof v === 'string' ? Date.parse(v) : NaN)
const text = (v: unknown) => (typeof v === 'string' ? v : '')

/** A chat's rows as they come (the latest first), made messages in the order they were said. */
export function readMessages(rows: Row[]): Message[] {
  return rows
    .map((r) => {
      const token = text(r.token)
      return {
        key: `${token ? 'g' : 'm'}${r.id}`,
        mine: r.mine === true,
        at: time(r.at),
        text: text(r.body),
        ...(token && { game: { token, ply: typeof r.ply === 'number' ? r.ply : null, title: text(r.title), note: text(r.note) } }),
      }
    })
    .reverse()
}

/** Asks again for your chats, and for the ones opened since the app did. */
export async function refreshChats(): Promise<void> {
  const me = accountNow().account?.id
  if (accountNow().status !== 'signed-in') return
  try {
    const c = await client()
    const { data, error } = await c.rpc('my_chats')
    if (error || accountNow().account?.id !== me) return
    setState({
      loaded: true,
      chats: ((data ?? []) as Row[]).map((r) => ({
        username: String(r.username),
        avatarUrl: (r.avatar_url as string | null) ?? null,
        lichess: (r.lichess as string | null) ?? null,
        friends: r.friends === true,
        activeAt: Number.isNaN(time(r.active_at)) ? null : time(r.active_at),
        at: time(r.last_at),
        text: text(r.last_text),
        game: r.last_game === true,
        mine: r.last_mine === true,
        unseen: Number(r.unseen) || 0,
      })),
    })
  } catch {
    // Offline: keep what's shown.
  }
}

/** Asks for a chat's latest, or with `older` for the ones before what's shown. */
export async function loadThread(name: string, older = false): Promise<void> {
  const before = older ? threadOf(name).messages[0]?.at : undefined
  // In the list that comes back, so no longer waiting.
  const gone = threadOf(name).pending.filter((m) => !m.state).map((m) => m.key)
  try {
    const c = await client()
    const { data, error } = await c.rpc('my_thread', { name, before: before ? new Date(before).toISOString() : null })
    if (error) return setThread(name, { failed: true })
    const got = readMessages((data ?? []) as Row[])
    const was = threadOf(name)
    const keys = new Set(got.map((m) => m.key))
    const kept = was.messages.filter((m) => !keys.has(m.key) && (older || (got.length && m.at < got[0].at)))
    setThread(name, {
      messages: older ? [...got, ...kept] : [...kept, ...got],
      pending: was.pending.filter((m) => !gone.includes(m.key)),
      // Asking for the latest says nothing about what's before the ones already here.
      more: older || !kept.length ? got.length === PAGE : was.more,
      loaded: true,
      failed: false,
    })
  } catch {
    setThread(name, { failed: true })
  }
}

let sent = 0
/** Sends a message; it shows at once. Returns an error message, or null. `again`: one that failed, tried again. */
export async function sendMessage(name: string, body: string, again?: string): Promise<string | null> {
  const words = body.trim().slice(0, MESSAGE_MAX)
  if (!words) return null
  const key = again ?? `p${++sent}`
  const put = (s: Message['state']) => {
    const others = threadOf(name).pending.filter((m) => m.key !== key)
    setThread(name, { pending: [...others, { key, mine: true, at: Date.now(), text: words, state: s }] })
  }
  put('sending')
  let result: unknown = null
  try {
    const c = await client()
    const { data, error } = await c.rpc('send_message', { name, body: words })
    if (!error) result = data
  } catch {
    // Offline: it stays, to be sent again.
  }
  if (result !== 'sent') {
    put('failed')
    if (result === 'busy') return 'That’s a lot of messages. Try again in a few minutes.'
    if (result === 'not-friends') return `You and ${name} aren’t friends any more.`
    return 'Couldn’t send it. Check your connection and try again.'
  }
  // Gone: the same on screen until the list comes back with it.
  setThread(name, { pending: threadOf(name).pending.map((m) => (m.key === key ? { ...m, state: undefined } : m)) })
  await Promise.all([loadThread(name), refreshChats()])
  return null
}

/** What was sent to you in a chat (or in all of them) is seen. */
export async function readChat(name?: string): Promise<void> {
  const mine = (c: Chat) => !name || keyOf(c.username) === keyOf(name)
  if (!state.chats.some((c) => mine(c) && c.unseen)) return
  setState({ chats: state.chats.map((c) => (mine(c) ? { ...c, unseen: 0 } : c)) })
  try {
    const c = await client()
    await c.rpc('read_chat', name ? { name } : {})
  } catch {
    // It shows as new next time; fine.
  }
}

/** A chat gone from here: you blocked them. */
export function dropChat(name: string): void {
  const { [keyOf(name)]: _, ...threads } = state.threads
  setState({ chats: state.chats.filter((c) => keyOf(c.username) !== keyOf(name)), threads })
}

// ── As they're sent ──

/** The live connection, as it opens; what it gives back closes it. */
let live: Promise<(() => void) | null> | null = null
let who: string | null = null
let opened = 0

async function listen(me: string): Promise<() => void> {
  const c = await client()
  const arrived = () => {
    void refreshChats()
    for (const name of Object.keys(state.threads)) void loadThread(name)
  }
  let soon: ReturnType<typeof setTimeout> | undefined
  // Read on another device: each message says so, so they're waited for and asked about once.
  const readElsewhere = () => {
    clearTimeout(soon)
    soon = setTimeout(() => void refreshChats(), 400)
  }
  const to = { event: 'INSERT', schema: 'public', filter: `recipient=eq.${me}` } as const
  const read = { ...to, event: 'UPDATE' } as const
  const ch = c
    // A name of its own each time: the last one may still be closing.
    .channel(`messages:${me}:${++opened}`)
    .on('postgres_changes', { ...to, table: 'messages' }, arrived)
    .on('postgres_changes', { ...to, table: 'shared_games' }, arrived)
    .on('postgres_changes', { ...read, table: 'messages' }, readElsewhere)
    .on('postgres_changes', { ...read, table: 'shared_games' }, readElsewhere)
    .subscribe()
  return () => void c.removeChannel(ch)
}

const hangUp = () => {
  void live?.then((close) => close?.())
  live = null
}

/** Listens while you're signed in and looking at the app; what came in between is asked for on the way back. */
function update() {
  const me = accountNow().status === 'signed-in' ? (accountNow().account?.id ?? null) : null
  if (me !== who) {
    who = me
    hangUp()
    setState(NONE)
  }
  if (!me || document.visibilityState !== 'visible') return hangUp()
  if (live) return
  live = listen(me).catch(() => null)
  void refreshChats()
  for (const name of Object.keys(state.threads)) void loadThread(name)
}

let started = false
function start() {
  if (started || typeof window === 'undefined') return
  started = true
  subscribeAccount(update)
  document.addEventListener('visibilitychange', update)
  // If the live connection is blocked or lost.
  setInterval(() => live && void refreshChats(), 120_000)
  update()
}

export function useChats(): State {
  start()
  return useSyncExternalStore(subscribe, () => state)
}

/** One chat, asked for as it opens. */
export function useThread(name: string): Thread {
  const { threads } = useChats()
  const signedIn = useAccount().status === 'signed-in'
  useEffect(() => {
    if (name && signedIn) void loadThread(name)
  }, [name, signedIn])
  return threads[keyOf(name)] ?? NO_THREAD
}

/** How many messages and games you haven't seen. */
export const unseenMessages = (chats: Chat[]): number => chats.reduce((n, c) => n + c.unseen, 0)

// ── A daily puzzle sent ──

/** What's sent: words anyone can read, which a chat shows as the puzzle's card. */
export const dailyMessage = (no: number) => `Daily puzzle #${no}: ${SITE}/daily/${no}`
/** The puzzle's number, when a message is one. */
export function sentDaily(body: string): number | null {
  const no = Number(/^Daily puzzle #(\d{1,5}): /.exec(body)?.[1])
  return no > 0 && body === dailyMessage(no) ? no : null
}

// ── What Rookahead writes ──

export type NotePart = string | { label: string; to: string }
export type NoteBlock = { kind: 'title'; text: string } | { kind: 'text'; parts: NotePart[] } | { kind: 'button'; label: string; to: string } | { kind: 'answer'; label: string }

/** A page of ours or a secure address, nothing else. */
const LINK = /\[([^\]\n]+)\]\((\/(?!\/)[^\s)]*|https:\/\/[^\s)]+)\)/g

/** An answer to press under the message: "[Already done](answer)" on a line of its own. */
const ANSWER = /^\[([^\]\n]+)\]\(answer\)$/

/** "# Words" is the heading, [words](address) a link, and a button on a line of its own; an empty line starts a paragraph. */
export function readNote(body: string): NoteBlock[] {
  const blocks: NoteBlock[] = []
  let lines: string[] = []
  const paragraph = () => {
    const words = lines.join('\n').trim()
    lines = []
    if (!words) return
    const parts: NotePart[] = []
    let from = 0
    for (const m of words.matchAll(LINK)) {
      if (m.index > from) parts.push(words.slice(from, m.index))
      parts.push({ label: m[1], to: m[2] })
      from = m.index + m[0].length
    }
    if (from < words.length) parts.push(words.slice(from))
    blocks.push({ kind: 'text', parts })
  }
  for (const line of body.split('\n')) {
    const [only] = line.trim().matchAll(LINK)
    const answer = ANSWER.exec(line.trim())
    if (answer) {
      paragraph()
      blocks.push({ kind: 'answer', label: answer[1] })
    } else if (only && only[0] === line.trim()) {
      paragraph()
      blocks.push({ kind: 'button', label: only[1], to: only[2] })
    } else if (!blocks.length && !lines.length && line.startsWith('# ')) blocks.push({ kind: 'title', text: line.slice(2).trim() })
    else if (!line.trim()) paragraph()
    else lines.push(line)
  }
  paragraph()
  return blocks
}

/** Its first words, for the list of chats (which may cut it in the middle of a link). */
export const noteStart = (body: string) =>
  body
    .replace(/^# .*\n+(?=\S)/, '')
    .replace(/^# /, '')
    .replace(/^\[[^\]\n]+\]\(answer\)$/gm, '')
    .replace(LINK, '$1')
    .replace(/\[([^\]\n]*)(\]\([^)]*)?$/, '$1')
    .replace(/\s+/g, ' ')
    .trim()

// ── How a chat reads ──

const CLOCK = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const WEEKDAY = new Intl.DateTimeFormat('en', { weekday: 'short' })
const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
export const clockTime = (at: number) => CLOCK.format(at)

/** "12:41" today, "Sat" this week, "9 Dec" before that. */
export function chatTime(at: number, now = new Date()): string {
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000)
  return days <= 0 ? CLOCK.format(at) : days < 7 ? WEEKDAY.format(at) : DATE.format(at)
}

/** Said one after another: a message this long after the last starts a new group. */
const GROUP_MS = 10 * 60_000

export interface MessageGroup {
  /** Over the first of a day. */
  day?: string
  mine: boolean
  /** When the last was said. */
  at: number
  items: Message[]
}

/** Messages by who said them, a group for each time they wrote. */
export function groupMessages(messages: Message[], now = new Date()): MessageGroup[] {
  const groups: MessageGroup[] = []
  let day = ''
  for (const m of messages) {
    const today = dayLabel(m.at, now)
    const last = groups.at(-1)
    if (last && day === today && last.mine === m.mine && m.at - last.at < GROUP_MS) {
      last.items.push(m)
      last.at = m.at
    } else groups.push({ ...(day !== today && { day: today }), mine: m.mine, at: m.at, items: [m] })
    day = today
  }
  return groups
}
