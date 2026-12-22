import { useEffect, useSyncExternalStore } from 'react'
import { accountNow, useAccount } from './account'
import { askPlayers } from './players'
import { usageListeners, type UsageEvent } from './usage'
import { earn, NOTHING_YET, type XpDay } from './xp'

// Your own XP, for the level at the top of the pages that earn it (LevelCount). The database has the real number; what
// you do here is added at once, by the same rules, and put right the next time it's asked.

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
let gain: { n: number; xp: number } | null = null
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
  listeners.forEach((l) => l())
}

usageListeners.add((event: UsageEvent, detail: string) => {
  const { status, account } = accountNow()
  const now = known(account?.id)
  if (status !== 'signed-in' || !now) return
  const { day, xp } = earn(now.day.date === today() ? now.day : { ...NOTHING_YET, date: today() }, event, detail)
  if (!xp) return
  sinceAsked += xp
  gain = { n: (gain?.n ?? 0) + 1, xp }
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

/** Your XP right now, outside a component; null when it isn't known. */
export const myXpNow = (): number | null => known(accountNow().account?.id)?.total ?? null
