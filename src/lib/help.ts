import { useEffect, useState } from 'react'
import { accountNow, client } from './account'
import { logUse } from './usage'

// Help us get better (/help): the card that leads there, what people answer on the page, and the people named on it.

export type HelpTask = 'coach' | 'verdict'
export type VerdictAnswer = 'harsh' | 'right' | 'generous'

interface Kept {
  /** Home's banner was closed. */
  closed: boolean
  /** The last day the card was noted as seen. */
  seen: string
  /** The moves already answered, as "coach 0336-21". */
  done: string[]
}

// (index.html reads it too: the banner's place on the loading screen.)
const KEY = 'rookahead.help'

export function loadHelp(): Kept {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Kept> | null
    return {
      closed: kept?.closed === true,
      seen: typeof kept?.seen === 'string' ? kept.seen : '',
      done: Array.isArray(kept?.done) ? kept.done.filter((d) => typeof d === 'string') : [],
    }
  } catch {
    return { closed: false, seen: '', done: [] }
  }
}

function save(change: Partial<Kept>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...loadHelp(), ...change }))
  } catch {
    // Asked again next time; harmless.
  }
}

/** The card is on the screen: noted once a day. */
export function cardSeen(): void {
  const today = new Date().toISOString().slice(0, 10)
  // A guest's isn't noted, so the day stays open for when they've signed in.
  if (accountNow().status === 'guest' || loadHelp().seen === today) return
  save({ seen: today })
  logUse('help', 'seen')
}

export function closeCard(): void {
  save({ closed: true })
  logUse('help', 'closed')
}

/** The moves still to ask about, in an order of their own each time. */
export function toAsk<T extends { id: string }>(task: HelpTask, moves: T[]): T[] {
  const { done } = loadHelp()
  const left = moves.filter((m) => !done.includes(`${task} ${m.id}`))
  for (let i = left.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[left[i], left[j]] = [left[j], left[i]]
  }
  return left
}

export const ANSWER_MAX = 500

/** Sends an answer. Returns an error message, or null. */
export async function sendAnswer(task: HelpTask, item: string, answer: string): Promise<string | null> {
  try {
    const c = await client()
    const { error } = await c.from('help_answers').insert({ task, item, answer: answer.trim().slice(0, ANSWER_MAX), build: __BUILD__ })
    if (error?.code === 'P0001') return 'Lots of answers are coming in right now. Please try again in a while.'
    if (error) return 'Couldn’t send it. Try again.'
    save({ done: [...loadHelp().done, `${task} ${item}`] })
    return null
  } catch {
    return 'Couldn’t send it. Try again.'
  }
}

const NAMES: Record<string, string> = { K: 'King', Q: 'Queen', R: 'Rook', B: 'Bishop', N: 'Knight' }

/** A move in words: "Knight to e2", "Pawn takes d5". */
export function moveWords(san: string): string {
  if (san.startsWith('O-O')) return 'Castles'
  const m = /^([KQRBN])?[a-h]?[1-8]?(x)?([a-h][1-8])/.exec(san)
  return m ? `${m[1] ? NAMES[m[1]] : 'Pawn'} ${m[2] ? 'takes' : 'to'} ${m[3]}` : san
}

/** Whose help was used, and what changed. */
export interface Thanked {
  username: string
  avatarUrl: string | null
  what: string
  /** "2026-12-20". */
  day: string
}

export interface HelpPeople {
  made: Thanked[]
  /** The first five supporters, #1 first. */
  first: { username: string; no: number }[]
}

export function readPeople(raw: unknown): HelpPeople {
  const o = (typeof raw === 'object' && raw ? raw : {}) as { made?: unknown; first?: unknown }
  const rows = (list: unknown) => (Array.isArray(list) ? list : []).filter((r): r is Record<string, unknown> => typeof r === 'object' && r !== null && typeof (r as { username?: unknown }).username === 'string')
  return {
    made: rows(o.made)
      .filter((r) => typeof r.what === 'string' && typeof r.day === 'string')
      .map((r) => ({ username: r.username as string, avatarUrl: typeof r.avatar_url === 'string' ? r.avatar_url : null, what: r.what as string, day: r.day as string })),
    first: rows(o.first)
      .filter((r) => typeof r.no === 'number')
      .map((r) => ({ username: r.username as string, no: r.no as number })),
  }
}

let people: HelpPeople = { made: [], first: [] }

/** The people named on the page; nobody until it's known (and while there is nobody). */
export function useHelpPeople(): HelpPeople {
  const [now, setNow] = useState(people)
  useEffect(() => {
    let gone = false
    void (async () => {
      try {
        const { data, error } = await (await client()).rpc('help_people')
        if (error) return
        people = readPeople(data)
        if (!gone) setNow(people)
      } catch {
        // Offline: the page is whole without them.
      }
    })()
    return () => {
      gone = true
    }
  }, [])
  return now
}
