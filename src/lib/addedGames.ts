// Games you added to My games yourself: one played over the board, or on a site whose username you haven't given us.
// They can't be fetched again, so they sync with your account. Nobody else sees them: your public profile has only
// what's in the `games` store (supabase/schema.sql, player_page).
import { Chess } from 'chess.js'
import { timeText } from './clock'
import type { Color } from './evaluation'
import { gameKey } from './reviewCache'
import { markChanged, STORE_KEYS } from './syncBus'
import { mainline, mainlineToPgn, type GameTree, type PgnHeaders } from './tree'

export type Result = 'win' | 'loss' | 'draw'

export interface AddedGame {
  id: string
  /** The review cache's key for it. */
  key: string
  pgn: string
  color: Color
  opponent: string
  rating?: number
  result: Result
  /** "90+30", "10 min", "Untimed". */
  time: string
  /** When it was played (ms): the day is what you said, the hour only puts it in order. */
  playedAt: number
  opening?: string
  /** When it was last changed. */
  at: number
}

/** One you removed, remembered so another device's copy of it doesn't bring it back. */
interface Removed {
  id: string
  at: number
  removed: true
}

type Entry = AddedGame | Removed

const KEY = STORE_KEYS.added
export const ADDED_LIMIT = 500
const REMOVED_LIMIT = 200
const defaultStorage = (): Storage | undefined => (typeof localStorage === 'undefined' ? undefined : localStorage)

const isRemoved = (e: Entry): e is Removed => 'removed' in e

/** As stored; anything that isn't a game is left out. */
export function parseAdded(raw: unknown): Entry[] {
  if (!Array.isArray(raw)) return []
  return raw.filter((e: Partial<AddedGame & Removed> | null): e is Entry => Boolean(e && typeof e === 'object' && typeof e.id === 'string' && typeof e.at === 'number' && (e.removed || (typeof e.pgn === 'string' && typeof e.opponent === 'string' && typeof e.playedAt === 'number'))))
}

/** The games, and only the latest of the ones removed. */
function tidy(entries: Entry[]): Entry[] {
  const removed = entries.filter(isRemoved).sort((a, b) => b.at - a.at)
  return [...entries.filter((e) => !isRemoved(e)), ...removed.slice(0, REMOVED_LIMIT)]
}

/** Both sides' games, each as it was last changed. */
export function mergeAdded(local: Entry[], remote: Entry[]): Entry[] {
  const byId = new Map(remote.map((e) => [e.id, e]))
  for (const e of local) if (e.at >= (byId.get(e.id)?.at ?? 0)) byId.set(e.id, e)
  return tidy([...byId.values()])
}

function read(storage: Storage | undefined): Entry[] {
  try {
    return parseAdded(JSON.parse(storage?.getItem(KEY) ?? '[]'))
  } catch {
    return []
  }
}

export const loadAdded = (storage = defaultStorage()): AddedGame[] => read(storage).filter((e): e is AddedGame => !isRemoved(e))

function write(entries: Entry[], storage: Storage | undefined): boolean {
  try {
    if (!storage) return false
    storage.setItem(KEY, JSON.stringify(tidy(entries)))
  } catch {
    return false
  }
  markChanged('added', storage)
  return true
}

/** Adds a game, or changes it when it's there already. Why it couldn't, or null. */
export function saveAdded(game: AddedGame, storage = defaultStorage()): string | null {
  const entries = read(storage)
  const others = entries.filter((e) => e.id !== game.id)
  if (others.length === entries.length && others.filter((e) => !isRemoved(e)).length >= ADDED_LIMIT) return `You’ve added ${ADDED_LIMIT} games, which is as many as there’s room for.`
  return write([game, ...others], storage) ? null : 'There’s no room left to save it on this device.'
}

/** Whether it's there, or was and you removed it. */
export const everAdded = (id: string, storage = defaultStorage()): boolean => read(storage).some((e) => e.id === id)

export const removeAdded = (id: string, storage = defaultStorage()): boolean => write([{ id, at: Date.now(), removed: true }, ...read(storage).filter((e) => e.id !== id)], storage)

// ── What a game says about itself, to fill in the details with ──

const other = (c: Color): Color => (c === 'white' ? 'black' : 'white')
const SIDE = { white: 'White', black: 'Black' } as const

/** Who played `color`, when the game says; "You" is nobody's name. */
export const nameIn = (headers: PgnHeaders, color: Color): string => {
  const name = headers[SIDE[color]]?.trim() ?? ''
  return name === 'You' ? '' : name
}

export function ratingIn(headers: PgnHeaders, color: Color): string {
  const elo = headers[`${SIDE[color]}Elo`] ?? ''
  return /^[1-9]\d{1,3}$/.test(elo) ? elo : ''
}

/** Who won: what it says, or what its last position shows. */
export function winnerOf(headers: PgnHeaders, tree: GameTree): Color | 'draw' | null {
  const said = ({ '1-0': 'white', '0-1': 'black', '1/2-1/2': 'draw' } as const)[headers.Result ?? '']
  if (said) return said
  try {
    const end = new Chess(mainline(tree).at(-1)!.fen)
    if (end.isCheckmate()) return end.turn() === 'w' ? 'black' : 'white'
    if (end.isStalemate() || end.isInsufficientMaterial()) return 'draw'
  } catch {
    // A position chess.js won't load: it doesn't say.
  }
  return null
}

/** A name as a PGN can hold it. */
const asTag = (name: string) => name.replace(/["\\[\]\n\r]/g, ' ').replace(/\s+/g, ' ').trim()

export const resultFor = (winner: Color | 'draw', color: Color): Result => (winner === 'draw' ? 'draw' : winner === color ? 'win' : 'loss')

const pad = (n: number) => String(n).padStart(2, '0')
/** A day as a date box has it: "2026-12-14". */
export const dayValue = (ms: number): string => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** The day it was played, or today. */
export function dayIn(headers: PgnHeaders, now = Date.now()): string {
  for (const said of [headers.Date, headers.UTCDate]) {
    const m = /^(\d{4})\.(\d\d)\.(\d\d)$/.exec(said ?? '')
    const day = m && `${m[1]}-${m[2]}-${m[3]}`
    if (day && playedOn(day, now) !== null) return day
  }
  return dayValue(now)
}

/** When a game on that day counts as played: its midday, or now for today. Null for no such day, or one to come. */
export function playedOn(day: string, now = Date.now()): number | null {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(day)
  if (!m) return null
  const at = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12).getTime()
  if (dayValue(at) !== day || day < '1800' || day > dayValue(now)) return null
  return day === dayValue(now) ? now : at
}

/** The clocks to choose from, as a PGN writes them; a game with another one keeps its own. */
export const CLOCKS = [
  { group: 'Bullet', clocks: ['60+0', '120+1'] },
  { group: 'Blitz', clocks: ['180+0', '180+2', '300+0', '300+3'] },
  { group: 'Rapid', clocks: ['600+0', '600+5', '900+10'] },
  { group: 'Classical', clocks: ['1500+10', '1800+0', '1800+20', '2700+15', '3600+0', '3600+30', '5400+0', '5400+30', '7200+0'] },
] as const

/** Its clock as one of those is written ("5400+30"), or "-" for none. A tournament's "40/5400+30:1800+30" is its first stage. */
export function clockIn(headers: PgnHeaders): string {
  const m = /^(?:(\d+)\/)?(\d+)(?:\+(\d+))?(?::|$)/.exec(headers.TimeControl ?? '')
  // "1/86400" is a day a move.
  if (!m || (m[1] && Number(m[2]) >= 86400)) return '-'
  return Number(m[2]) > 0 ? `${m[2]}+${m[3] ?? 0}` : '-'
}

/** "5400+30" → "90+30"; "600+0" → "10 min"; "-" → "Untimed". */
export function clockName(clock: string): string {
  if (clock === '-') return 'Untimed'
  const [base, inc] = clock.split('+').map(Number)
  return timeText(`${+(base / 60).toFixed(1)}+${inc}`)
}

export interface Details {
  color: Color
  opponent: string
  rating: string
  result: Result
  day: string
  clock: string
}

/** The game as it's kept: its moves, under what you said about it. `was`: the one being changed. */
export function buildAdded(tree: GameTree, headers: PgnHeaders, d: Details, opening: string | undefined, was?: AddedGame, now = Date.now()): AddedGame {
  const me = SIDE[d.color]
  const them = SIDE[other(d.color)]
  const opponent = asTag(d.opponent)
  const rating = /^\d{2,4}$/.test(d.rating) ? Number(d.rating) : undefined
  const playedAt = was && dayValue(was.playedAt) === d.day ? was.playedAt : (playedOn(d.day, now) ?? now)
  const score = d.result === 'draw' ? '1/2-1/2' : (d.result === 'win') === (d.color === 'white') ? '1-0' : '0-1'
  const tags: PgnHeaders = {
    ...headers,
    [me]: nameIn(headers, d.color) || 'You',
    [them]: opponent,
    Date: d.day.replaceAll('-', '.'),
    Result: score,
    // Its own words for the clock ("40/5400+30:1800+30") stay unless you chose another.
    TimeControl: clockIn(headers) === d.clock ? (headers.TimeControl ?? '-') : d.clock,
  }
  if (rating) tags[`${them}Elo`] = String(rating)
  else delete tags[`${them}Elo`]
  // "White won by resignation" goes with the result it was said of.
  if (headers.Result !== score) delete tags.Termination
  return {
    id: was?.id ?? crypto.randomUUID(),
    key: gameKey(tags, mainline(tree)),
    pgn: mainlineToPgn(tree, tags),
    color: d.color,
    opponent,
    rating,
    result: d.result,
    time: clockName(d.clock),
    playedAt,
    opening,
    at: now,
  }
}
