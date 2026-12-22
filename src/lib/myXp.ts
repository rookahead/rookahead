import { useEffect, useState, useSyncExternalStore } from 'react'
import { accountNow, client, useAccount } from './account'
import { askPlayers } from './players'
import { sendUse, usageListeners, type UsageEvent } from './usage'
import { earn, levelAt, NOTHING_YET, readLog, type LogDay, type XpDay } from './xp'

// Your own XP, for your level on Home and the strip on the puzzle pages (components/Xp.tsx). The database has the real
// number; what you do here is added at once, by the same rules, and put right the next time it's asked. And the level
// you've just reached, until it has been shown (components/LevelUp.tsx).

interface Mine {
  id: string
  total: number
  /** What today (UTC) has earned here so far, for the day's limits. */
  day: XpDay
}

const KEY = 'rookahead.xp'
/** Asked again when a page with your level opens, at most this often. */
const ASK_EVERY_MS = 60_000

const listeners = new Set<() => void>()
let mine: Mine | null | undefined
/** The last XP earned while you've been here, numbered so the same amount twice shows twice. */
let gain: { n: number; xp: number; /** The level it was earned on. */ level: number } | null = null

/** A level reached and not shown yet. `now`: whatever reached it is over, and its page can show it. */
export interface LevelUp {
  id: string
  from: number
  to: number
  now: boolean
}
let up: LevelUp | null = null

/** A game or a puzzle is over as it earns. A review has only begun to be read, and a Sprint goes on. */
const isOver = (event: UsageEvent, detail: string) => event === 'bot_game' || event === 'online_game' || (event === 'puzzle_solved' && detail !== 'sprint')

function reached(id: string, before: number, after: number, now: boolean) {
  const waiting = up?.id === id ? up : null
  const from = levelAt(before).level
  const to = levelAt(after).level
  if (to > from) up = { id, from: waiting?.from ?? from, to, now }
  else if (waiting && now) up = { ...waiting, now }
}

const say = () => listeners.forEach((l) => l())

/** Who it couldn't be asked for, with nothing kept from before. */
let unknown: string | null = null
let asked: { id: string; at: number } | null = null
let sinceAsked = 0

const today = () => new Date().toISOString().slice(0, 10)
const whole = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0)

function load(): Mine | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as (Partial<Mine> & { day?: Partial<XpDay> }) | null
    if (typeof saved?.id !== 'string') return null
    const d = saved.day
    return { id: saved.id, total: whole(saved.total), day: { date: typeof d?.date === 'string' ? d.date : '', reviews: whole(d?.reviews), puzzles: whole(d?.puzzles), daily: whole(d?.daily), games: whole(d?.games) } }
  } catch {
    return null
  }
}

/** What's known of `id`'s, kept on this device. */
function known(id: string | null | undefined): Mine | null {
  if (mine === undefined) mine = load()
  return id && mine?.id === id ? mine : null
}

function keep(next: Mine) {
  mine = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Storage blocked: asked for again next time.
  }
  say()
}

usageListeners.add((event: UsageEvent, detail: string) => {
  const { status, account } = accountNow()
  const now = known(account?.id)
  if (status !== 'signed-in' || !now) return
  // (A day already full still ends with a puzzle or a game: one waiting can show.)
  if (up?.id === now.id && !up.now && isOver(event, detail)) {
    up = { ...up, now: true }
    say()
  }
  const { day, xp } = earn(now.day.date === today() ? now.day : { ...NOTHING_YET, date: today() }, event, detail)
  if (!xp) return
  sinceAsked += xp
  gain = { n: (gain?.n ?? 0) + 1, xp, level: levelAt(now.total).level }
  reached(now.id, now.total, now.total + xp, isOver(event, detail))
  keep({ ...now, total: now.total + xp, day })
})

async function ask(id: string, username: string) {
  if (asked?.id === id && Date.now() - asked.at < ASK_EVERY_MS) return
  asked = { id, at: Date.now() }
  sinceAsked = 0
  const list = await askPlayers(id)
  if (accountNow().account?.id !== id) return
  const me = list?.find((p) => p.username.toLowerCase() === username.toLowerCase())
  if (me) {
    unknown = null
    const had = known(id)
    // Earned while it was being asked: not in the answer yet. Something from today may still be on its way up, too, so
    // it never goes down on the day you earned it.
    const total = Math.max(me.xp.total + sinceAsked, had?.day.date === today() ? had.total : 0)
    // The day's visit is the one thing that earns with nothing to show for it here. More than that came from another
    // device, which has shown it.
    if (had && total - had.total <= 10) reached(id, had.total, total, false)
    return keep({ id, total, day: had?.day ?? NOTHING_YET })
  }
  asked = null
  if (!known(id)) {
    unknown = id
    listeners.forEach((l) => l())
  }
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** All your XP: what it was last time at once, then as it stands. undefined: not known yet; null: none to show (a guest, no username yet, or it couldn't be asked). */
export function useMyXp(): number | null | undefined {
  const { status, username, account } = useAccount()
  const id = account?.id ?? null
  const now = useSyncExternalStore(subscribe, () => known(id))
  const failed = useSyncExternalStore(subscribe, () => unknown)
  useEffect(() => {
    if (status === 'signed-in' && id && username) void ask(id, username)
  }, [status, id, username])
  if (status === 'guest' || (status === 'signed-in' && !username)) return null
  return now ? now.total : id && failed === id ? null : undefined
}

/** The last XP earned, to show as it comes. */
export const useXpGain = () => useSyncExternalStore(subscribe, () => gain)

/** The level you've reached and haven't been shown. */
export function useLevelUp(): LevelUp | null {
  const id = useAccount().account?.id
  const now = useSyncExternalStore(subscribe, () => up)
  return now && now.id === id ? now : null
}

/** One is about to show where you are. */
export const levelUpNow = () => Boolean(up?.now && up.id === accountNow().account?.id)

/** A Sprint's run is over: one reached in it can show. */
export function levelUpReady() {
  if (!up || up.now) return
  up = { ...up, now: true }
  say()
}

/** You'd moved on before it showed: it waits for the next moment. */
export function levelUpLater() {
  if (!up?.now) return
  up = { ...up, now: false }
  say()
}

export function levelUpShown() {
  up = null
  say()
}

/** The log as last asked for, so coming back to its page doesn't start it over. */
let lastLog: { id: string; days: LogDay[] } | null = null

/** The last 30 days your XP came in, the newest first. undefined: asking; false: it couldn't be asked. */
export function useXpLog(): LogDay[] | undefined | false {
  const id = useAccount().account?.id ?? null
  const [got, setGot] = useState<{ id: string; days: LogDay[] | false } | null>(lastLog)
  useEffect(() => {
    if (!id) return
    let live = true
    void (async () => {
      let days: LogDay[] | null = null
      try {
        // What you've just done goes up to the log first.
        await sendUse()
        const { data, error } = await (await client()).rpc('my_xp')
        days = error ? null : readLog(data)
      } catch {
        // Offline: what was there stays.
      }
      if (days) lastLog = { id, days }
      if (live) setGot(days ? { id, days } : lastLog?.id === id ? lastLog : { id, days: false })
    })()
    return () => {
      live = false
    }
  }, [id])
  return got && got.id === id ? got.days : undefined
}
