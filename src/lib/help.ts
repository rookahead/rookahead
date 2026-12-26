import { useEffect, useState } from 'react'
import { client } from './account'
import { readBadges, type Badge } from './badges'

// Become a contributor (/help): what people answer on the page, and the people named on it.

export type HelpTask = 'coach' | 'verdict'
export type VerdictAnswer = 'harsh' | 'right' | 'generous'

interface Kept {
  /** The moves already answered, as "coach 0336-21". */
  done: string[]
}

const KEY = 'rookahead.help'

export function loadHelp(): Kept {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Kept> | null
    return {
      done: Array.isArray(kept?.done) ? kept.done.filter((d) => typeof d === 'string') : [],
    }
  } catch {
    return { done: [] }
  }
}

function save(change: Partial<Kept>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...loadHelp(), ...change }))
  } catch {
    // Asked again next time; harmless.
  }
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

/** Someone who helped: their badges for it, and what changed when their help was used. */
export interface Helper {
  username: string
  avatarUrl: string | null
  what: string | null
  badges: Badge[]
}

export interface HelpPeople {
  /** The latest first. */
  people: Helper[]
  /** The first five supporters, #1 first. */
  first: { username: string; no: number }[]
}

export function readPeople(raw: unknown): HelpPeople {
  const o = (typeof raw === 'object' && raw ? raw : {}) as { people?: unknown; first?: unknown }
  const rows = (list: unknown) => (Array.isArray(list) ? list : []).filter((r): r is Record<string, unknown> => typeof r === 'object' && r !== null && typeof (r as { username?: unknown }).username === 'string')
  return {
    people: rows(o.people)
      .map((r) => ({ username: r.username as string, avatarUrl: typeof r.avatar_url === 'string' ? r.avatar_url : null, what: typeof r.what === 'string' ? r.what : null, badges: readBadges(r.badges) }))
      .filter((p) => p.badges.length),
    first: rows(o.first)
      .filter((r) => typeof r.no === 'number')
      .map((r) => ({ username: r.username as string, no: r.no as number })),
  }
}

let people: HelpPeople = { people: [], first: [] }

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
