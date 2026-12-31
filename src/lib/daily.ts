import { useEffect, useSyncExternalStore } from 'react'
import { accountNow, client, useAccount } from './account'
import { readLikers, type Liker } from './feed'
import { number, obj, text } from './readSafe'

// The daily puzzle's people: who solved it, and what they said of it (supabase/schema.sql, daily). The same for everyone,
// but for who you've blocked and what you've liked. What was said is asked for only once you've opened it.

export interface DayPeople {
  /** Accounts that solved it. */
  solved: number
  /** Up to four of them, you left out. */
  who: Liker[]
  /** You're counted among them. */
  mine: boolean
  comments: number
  /** Up to three who commented. */
  talkers: Liker[]
  /** You may comment: your profile is public. */
  may: boolean
}

export interface Said {
  id: number
  /** The comment it answers. */
  parent: number | null
  at: number
  /** None: it was taken down, but has answers. */
  by: Liker | null
  say: string
  mine: boolean
  likes: number
  liked: boolean
}
export interface Thread extends Said {
  answers: Said[]
}
export type Sort = 'top' | 'new'

export const SAY_MAX = 300

export function readDay(raw: unknown): DayPeople | null {
  const d = obj(raw)
  if (typeof d.solved !== 'number') return null
  return { solved: number(d.solved, 0, 1e9) ?? 0, who: readLikers(d.who), mine: d.mine === true, comments: number(d.comments, 0, 1e9) ?? 0, talkers: readLikers(d.talkers), may: d.may === true }
}

export function readTalk(raw: unknown): Said[] | null {
  if (!Array.isArray(raw)) return null
  return raw.map(obj).flatMap((c) => {
    if (typeof c.id !== 'number') return []
    const [by = null] = readLikers([c])
    const say = text(c.say, SAY_MAX) ?? ''
    if (c.gone !== true && (!by || !say)) return []
    return [
      {
        id: c.id,
        parent: typeof c.parent === 'number' ? c.parent : null,
        at: Date.parse(String(c.at)) || 0,
        by: c.gone === true ? null : by,
        say,
        mine: c.mine === true,
        likes: number(c.likes, 0, 1e9) ?? 0,
        liked: c.liked === true,
      },
    ]
  })
}

/** Each comment with its answers, oldest first. The most liked first, or the newest; what you've just written (`fresh`) is over them all. */
export function threads(talk: Said[], sort: Sort, fresh: ReadonlySet<number> = new Set()): Thread[] {
  return talk
    .filter((c) => c.parent === null)
    .map((c) => ({ ...c, answers: talk.filter((a) => a.parent === c.id) }))
    .sort((a, b) => Number(fresh.has(b.id)) - Number(fresh.has(a.id)) || (sort === 'top' && b.likes - a.likes) || (sort === 'new' || fresh.has(a.id) ? b.id - a.id : a.id - b.id))
}

interface State {
  /** Whose view it is. */
  who: string | null
  /** false: it couldn't be had. */
  days: Record<number, DayPeople | false>
  talk: Record<number, Said[] | false>
  /** What you've written since you came. */
  fresh: ReadonlySet<number>
}
let state: State = { who: null, days: {}, talk: {}, fresh: new Set() }
const listeners = new Set<() => void>()
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}
const me = () => accountNow().account?.id ?? null

/** What a function of the database's says, or null when it couldn't be reached. */
async function call(name: string, args: Record<string, unknown>): Promise<unknown> {
  try {
    const { data, error } = await (await client()).rpc(name, args)
    return error ? null : (data as unknown)
  } catch {
    return null
  }
}

/** Asks again; what's there stays when it can't be had. */
async function askDay(day: number) {
  const who = me()
  if (state.who !== who) set({ who, days: {}, talk: {}, fresh: new Set() })
  const got = readDay(await call('daily', { for_day: day }))
  if (state.who === who && (got || !state.days[day])) set({ days: { ...state.days, [day]: got ?? false } })
}
/** (Also as the button to it is pointed at, so it's there as it opens.) */
export async function askTalk(day: number) {
  const who = me()
  const got = readTalk(await call('daily_talk', { for_day: day }))
  if (state.who === who && (got || !state.talk[day])) set({ talk: { ...state.talk, [day]: got ?? false } })
}

/** The day's people; undefined while they're on their way, false when they can't be had. `solved`: you've solved it, which is counted if it wasn't. */
export function useDayPeople(day: number, solved: boolean): DayPeople | false | undefined {
  const { status, account } = useAccount()
  const who = account?.id ?? null
  const s = useSyncExternalStore(subscribe, () => state)
  useEffect(() => {
    if (status !== 'loading') void askDay(day)
  }, [day, status, who])
  const people = s.who === who ? s.days[day] : undefined
  const count = status === 'signed-in' && solved && Boolean(people) && !(people as DayPeople).mine
  useEffect(() => {
    if (count) void call('daily_solve', { for_day: day }).then((done) => (done === true ? askDay(day) : undefined))
  }, [count, day])
  return people
}

/** What was said, asked for as it's opened; undefined while it's on its way, false when it can't be had. */
export function useTalk(day: number): { talk: Said[] | false | undefined; fresh: ReadonlySet<number> } {
  const s = useSyncExternalStore(subscribe, () => state)
  useEffect(() => void askTalk(day), [day])
  return { talk: s.talk[day], fresh: s.fresh }
}

/** "12m", "6h", "3d": when it was said. */
export function saidAgo(at: number, now = Date.now()): string {
  const mins = Math.max(0, Math.round((now - at) / 60_000))
  if (mins < 1) return 'now'
  if (mins < 60) return `${mins}m`
  const hours = Math.round(mins / 60)
  return hours < 24 ? `${hours}h` : `${Math.round(hours / 24)}d`
}

const SAID: Record<string, string> = {
  private: 'Only a public profile can comment.',
  busy: 'That’s a lot in one hour. Try again later.',
  wrong: 'That comment isn’t there any more.',
}

/** Says something, or answers a comment. What went wrong, or null. */
export async function sendSaid(day: number, say: string, answers: number | null): Promise<string | null> {
  const got = obj(await call('daily_comment', { for_day: day, say, answers }))
  if (got.said !== 'sent') return SAID[String(got.said)] ?? 'That didn’t go. Check your connection and try again.'
  set({ fresh: new Set([...state.fresh, Number(got.id)]) })
  await Promise.all([askTalk(day), askDay(day)])
  return null
}

const change = (day: number, id: number, how: (c: Said) => Said) => {
  const talk = state.talk[day]
  if (talk) set({ talk: { ...state.talk, [day]: talk.map((c) => (c.id === id ? how(c) : c)) } })
}

/** Likes it, or takes that back: at once here, and put right if it couldn't be. */
export async function likeSaid(day: number, c: Said): Promise<void> {
  const liked = !c.liked
  change(day, c.id, (x) => ({ ...x, liked, likes: Math.max(0, x.likes + (liked ? 1 : -1)) }))
  const likes = await call('like_daily_comment', { comment: c.id, liked })
  change(day, c.id, (x) => (typeof likes !== 'number' ? { ...x, liked: c.liked, likes: c.likes } : x.liked === liked ? { ...x, likes } : x))
}

/** Takes down your own, or reports somebody else's. Whether it worked. */
export async function dropSaid(day: number, c: Said): Promise<boolean> {
  if ((await call(c.mine ? 'delete_daily_comment' : 'report_daily_comment', { comment: c.id })) !== true) return false
  await Promise.all([askTalk(day), askDay(day)])
  return true
}
