import { useEffect, useSyncExternalStore } from 'react'
import { accountNow, client, openAccountPage, subscribeAccount, useAccount } from './account'
import { keptBadges, refreshBadges, TESTER_DAYS, useMyBadges, type MyBadges } from './badges'
import { INVITE_DAYS, INVITE_FRIENDS } from './invite'
import { logUse } from './usage'

// The jobs on /help: join one, and it counts towards its badge. Joining is kept with the account (public.contributors in
// supabase/schema.sql); how far along you are comes from there and from your badges.

export type Job = 'analyst' | 'tester' | 'bug' | 'designer' | 'crew'
const JOBS: Job[] = ['analyst', 'tester', 'bug', 'designer', 'crew']

/** Moves to explain for the analyst's badge. (Never Coach: that's for real ones.) */
export const ANALYST_MOVES = 10

interface Roles {
  jobs: Job[]
  /** Moves explained, as many as the badge needs at most. */
  explained: number
}

/** What my_roles answers with, made safe; null when it's none of it. */
export function readRoles(raw: unknown): Roles | null {
  const r = raw && typeof raw === 'object' ? (raw as { jobs?: unknown; explained?: unknown }) : null
  if (!r || !Array.isArray(r.jobs)) return null
  const had = r.jobs
  return { jobs: JOBS.filter((j) => had.includes(j)), explained: typeof r.explained === 'number' ? Math.min(ANALYST_MOVES, Math.max(0, Math.round(r.explained))) : 0 }
}

export interface Standing {
  joined: boolean
  /** Its badge is yours. */
  earned: boolean
  at: number
  of: number
  /** They have to open the app for the days to go on. */
  waits: boolean
}

/** Where you are with one. Whoever already did some of it has joined, pressed Join or not. */
export function standing(job: Job, roles: Roles | null, mine: MyBadges | null): Standing {
  const earned = Boolean(mine?.badges.some((b) => b.kind === job))
  const [at, of] = {
    analyst: [roles?.explained ?? 0, ANALYST_MOVES],
    tester: [mine?.tester?.day ?? 0, TESTER_DAYS],
    bug: [0, 1],
    designer: [0, 1],
    crew: [Math.min(INVITE_FRIENDS, mine?.invited.filter((f) => f.days >= INVITE_DAYS).length ?? 0), INVITE_FRIENDS],
  }[job]
  const started = at > 0 || (job === 'tester' && Boolean(mine?.tester)) || (job === 'crew' && Boolean(mine?.invited.length))
  return { joined: earned || started || Boolean(roles?.jobs.includes(job)), earned, at, of, waits: job === 'tester' && at > 0 && Boolean(mine?.tester?.open) }
}

// Kept in this browser too, so the page is right on its first frame.
const KEY = 'rookahead.jobs'
/** The one a guest pressed, joined once they're back with an account (in this tab). */
const WANTED = 'rookahead.wantedJob'

/** `told`: it was asked for and came back, or couldn't. */
let mine: { id: string; roles: Roles | null; told: boolean } | null = null
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((l) => l())

const myId = () => {
  const { status, account, username } = accountNow()
  return status === 'signed-in' && username ? (account?.id ?? null) : null
}

function kept(): { id: string; roles: Roles } | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { id?: unknown; roles?: unknown } | null
    const roles = readRoles(saved?.roles)
    return roles && typeof saved?.id === 'string' ? { id: saved.id, roles } : null
  } catch {
    return null
  }
}

function set(id: string, roles: Roles | null) {
  mine = { id, roles, told: true }
  try {
    if (roles) localStorage.setItem(KEY, JSON.stringify({ id, roles }))
  } catch {
    // Storage blocked: asked for again next time.
  }
  tell()
}

/** Asks how you stand, joining `job` first when there's one. False: it couldn't. */
async function ask(job?: Job): Promise<boolean> {
  const id = myId()
  if (!id) return false
  let roles: Roles | null = null
  try {
    const c = await client()
    const { data, error } = await (job ? c.rpc('join_job', { job }) : c.rpc('my_roles'))
    roles = error ? null : readRoles(data)
  } catch {
    // Offline: as last known.
  }
  if (myId() !== id) return false
  set(id, roles ?? (mine?.id === id ? mine.roles : null))
  // The tenth answer brings the badge.
  if (roles?.explained === ANALYST_MOVES) void refreshBadges()
  return Boolean(roles)
}

/** Again, after some of it was done. */
export const refreshRoles = () => void ask()

/** Joins it; a guest makes an account first and comes back to it. False: it couldn't. */
export async function joinJob(job: Job): Promise<boolean> {
  logUse('help', `join-${job}`)
  if (accountNow().status === 'guest') {
    try {
      sessionStorage.setItem(WANTED, job)
    } catch {
      // Storage blocked: they press Join again.
    }
    openAccountPage('signup')
    return true
  }
  return ask(job)
}

function wanted(): Job | undefined {
  try {
    const job = JOBS.find((j) => j === sessionStorage.getItem(WANTED))
    sessionStorage.removeItem(WANTED)
    return job
  } catch {
    return undefined
  }
}

function check() {
  const id = myId()
  if (id) {
    if (mine?.id === id) return
    const had = kept()
    mine = { id, roles: had?.id === id ? had.roles : null, told: false }
    tell()
    void ask(wanted())
  } else if (accountNow().status === 'guest' && mine) {
    mine = null
    try {
      localStorage.removeItem(KEY)
    } catch {
      // Storage blocked.
    }
    tell()
  }
}

/** Yours, for the page: `known` once it can say what you've joined, so no button is there for a moment and then another. */
export function useJobs(): { known: boolean; of: (job: Job) => Standing; mine: MyBadges | null } {
  const { status, username } = useAccount()
  const badges = useMyBadges()
  const roles = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => mine,
  )
  useEffect(() => {
    // Back on the page: whatever was done elsewhere counts.
    if (mine) void ask()
    const stop = subscribeAccount(check)
    check()
    return stop
  }, [])
  // While a reload restores who's signed in: as last known.
  const loading = status === 'loading'
  const jobs = loading ? (kept()?.roles ?? null) : (roles?.roles ?? null)
  const yours = loading ? keptBadges() : badges
  const known = status === 'guest' || (status === 'signed-in' && !username) || Boolean(jobs) || Boolean(roles?.told)
  return { known, of: (job) => standing(job, jobs, yours), mine: yours }
}
