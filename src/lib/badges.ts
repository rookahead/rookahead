import { useEffect, useSyncExternalStore } from 'react'
import { ACCOUNTS_ENABLED, accountNow, client, subscribeAccount } from './account'
import { inApp } from './install'
import { loadTesters } from './testers'

// Badges: a founding member's, claimed after a few days here and numbered, a tester's, earned over two weeks in the Android
// app, the crew's, for bringing three friends (invite.ts), an analyst's, for explaining ten moves (contribute.ts), and those given by hand: a bug
// hunter's, a designer's (an idea we used), the club's (the Castle, for people whose help was used) and a supporter's,
// the first five of them numbered in a badge of their own. The database decides (supabase/schema.sql, my_badges); someone else's come with
// their profile (playerPage.ts).

export type BadgeKind = 'founder' | 'castle' | 'crew' | 'analyst' | 'tester' | 'bug' | 'designer' | 'first' | 'supporter'

export interface Badge {
  kind: BadgeKind
  /** A founding member's number, or one of the first five supporters'. */
  no: number | null
}

export const BADGE_NAME: Record<BadgeKind, string> = {
  founder: 'Founding member',
  castle: 'The Castle',
  crew: 'Crew',
  analyst: 'Analyst',
  tester: 'Tester',
  bug: 'Bug hunter',
  designer: 'Designer',
  first: 'First five',
  supporter: 'Supporter',
}
export const BADGE_KINDS = Object.keys(BADGE_NAME) as BadgeKind[]

/** "Founding member #23", "First five #2". */
export const badgeTitle = ({ kind, no }: Badge) => (no === null ? BADGE_NAME[kind] : `${BADGE_NAME[kind]} ${badgeNo({ kind, no })}`)
/** The number as its ribbon has it. */
export const badgeNo = ({ no }: Badge) => `#${no}`

/** What the database (or this browser) had, made safe, in the order they're shown. */
export function readBadges(raw: unknown): Badge[] {
  const rows = Array.isArray(raw) ? (raw as ({ kind?: unknown; no?: unknown } | null)[]) : []
  return BADGE_KINDS.flatMap((kind) => {
    const row = rows.find((r) => r?.kind === kind)
    if (!row) return []
    return [{ kind, no: (kind === 'founder' || kind === 'first') && typeof row.no === 'number' ? row.no : null }]
  })
}

/** Days on Rookahead before you can claim founder, and days testing the app before the badge comes. */
export const FOUNDER_DAYS = 3
export const TESTER_DAYS = 14

/** Someone who joined with your link. */
export interface Invited {
  username: string
  avatarUrl: string | null
  /** Days they've used Rookahead on, as many as they need to count at most. */
  days: number
  /** When they joined (ms). */
  at: number
}

/** Yours, and how far along the others are. */
export interface MyBadges {
  badges: Badge[]
  /** When each was given (ms). */
  given: Partial<Record<BadgeKind, number>>
  /** Founding members there's still room for. */
  left: number
  /** Ten were just claimed, so the banner on Home waits a few days (the bell still offers it). */
  resting: boolean
  /** Days you've used Rookahead, FOUNDER_DAYS at most. */
  days: number
  /** Once you've joined the app's test: the day you're on (null before the app's first opened), and whether it waits for
   *  you to open it. */
  tester: { day: number | null; open: boolean } | null
  /** The first of them first. */
  invited: Invited[]
}

const count = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0)

/** What my_badges answers with, made safe; null when it's none of it. */
export function readMine(raw: unknown): MyBadges | null {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null
  if (!r || !Array.isArray(r.badges)) return null
  const t = r.tester && typeof r.tester === 'object' ? (r.tester as Record<string, unknown>) : null
  const badges = readBadges(r.badges)
  return {
    badges,
    given: Object.fromEntries(
      badges.flatMap(({ kind }) => {
        const at = Date.parse(String((r.badges as ({ kind?: unknown; at?: unknown } | null)[]).find((b) => b?.kind === kind)?.at))
        return Number.isFinite(at) ? [[kind, at]] : []
      }),
    ),
    left: count(r.left),
    resting: r.resting === true,
    days: Math.min(FOUNDER_DAYS, count(r.days)),
    tester: t && { day: typeof t.day === 'number' ? count(t.day) : null, open: t.open === true },
    invited: (Array.isArray(r.invited) ? (r.invited as (Record<string, unknown> | null)[]) : []).flatMap((f) =>
      typeof f?.username === 'string' ? [{ username: f.username, avatarUrl: typeof f.avatar_url === 'string' ? f.avatar_url : null, days: count(f.days), at: Date.parse(String(f.at)) || 0 }] : [],
    ),
  }
}

const has = (m: MyBadges | null, kind: BadgeKind) => Boolean(m?.badges.some((b) => b.kind === kind))
/** Enough days, a number left, and not claimed yet. */
export const canClaim = (m: MyBadges | null): boolean => Boolean(m) && !has(m, 'founder') && m!.days >= FOUNDER_DAYS && m!.left > 0

/** How long the bell says a badge came, or a friend. */
const NEWS_MS = 30 * 24 * 3_600_000
/** The badges that came by themselves, or were given, lately: all but a founding member's. */
export const earnedLately = (m: MyBadges | null, now = Date.now()): BadgeKind[] => (m?.badges ?? []).map((b) => b.kind).filter((k) => k !== 'founder' && now - (m!.given[k] ?? 0) < NEWS_MS)

/** The friends who joined with your link lately, the last of them first. */
export const joinedLately = (m: MyBadges | null, now = Date.now()): Invited[] => (m?.invited ?? []).filter((f) => now - f.at < NEWS_MS).reverse()

// Kept in this browser too (as it was sent), so your profile has them from its first frame.
const KEY = 'rookahead.badges'
let mine: { id: string; had: MyBadges | null } | null = null
let asked: string | null = null
const listeners = new Set<() => void>()

const myId = () => {
  const { status, account, username } = accountNow()
  return status === 'signed-in' && username ? (account?.id ?? null) : null
}

function kept(id: string): MyBadges | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { id?: unknown; raw?: unknown } | null
    return saved?.id === id ? readMine(saved.raw) : null
  } catch {
    return null
  }
}

/** Yours as last known here, while a reload restores who's signed in: for what has to be right on the first frame. */
export function keptBadges(): MyBadges | null {
  if (mine?.had || accountNow().status !== 'loading') return mine?.had ?? null
  try {
    const you = JSON.parse(localStorage.getItem('rookahead.username') ?? 'null') as { id?: unknown } | null
    return typeof you?.id === 'string' ? kept(you.id) : null
  } catch {
    return null
  }
}

const tell = () => listeners.forEach((l) => l())

/** Asks one of the database's functions, each of which answers with how your badges stand now. False: it couldn't. */
async function call(fn: 'my_badges' | 'claim_founder' | 'join_testers'): Promise<boolean> {
  const id = myId()
  if (!id) return false
  try {
    const c = await client()
    const { data, error } = await c.rpc(fn, fn === 'claim_founder' ? {} : { app: inApp() })
    const had = error ? null : readMine(data)
    if (!had) return false
    if (myId() !== id) return false
    mine = { id, had }
    try {
      localStorage.setItem(KEY, JSON.stringify({ id, raw: data }))
    } catch {
      // Storage blocked: asked for again next time.
    }
    tell()
    return true
  } catch {
    return false
  }
}

/** Founding member, the next number. */
export const claimFounder = () => call('claim_founder')
/** Your founding member's number, once it's claimed. */
export const founderNo = (): number | null => mine?.had?.badges.find((b) => b.kind === 'founder')?.no ?? null
/** Joins the Android app's test. */
export const joinTesters = () => call('join_testers')
/** Asks again: the days go up while a tab stays open. */
export const refreshBadges = () => call('my_badges')

async function ask(id: string) {
  asked = id
  if (!(await refreshBadges())) {
    // Not known yet: asked again next time the account changes.
    asked = null
    return
  }
  // Join was pressed before they had an account, or before there were badges.
  if (mine?.had && !mine.had.tester && loadTesters().steps[0]) await joinTesters()
}

/** Follows who's signed in: what's kept for them at once, then what the database has. */
function check() {
  const id = myId()
  if (id) {
    if (mine?.id !== id) mine = { id, had: kept(id) }
    if (asked !== id) void ask(id)
  } else if (accountNow().status === 'guest') {
    asked = null
    if (!mine) return
    mine = null
    try {
      localStorage.removeItem(KEY)
    } catch {
      // Storage blocked.
    }
    tell()
  }
}

let started = false
/** From the app's start: opening the Android app is what moves a tester's days on. */
export function followBadges(): void {
  if (started || !ACCOUNTS_ENABLED) return
  started = true
  subscribeAccount(check)
  check()
}

/** Null for a guest, and until it's known. */
export function useMyBadges(): MyBadges | null {
  useEffect(followBadges, [])
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => mine?.had ?? null,
  )
}
