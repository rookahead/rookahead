import { Chess } from 'chess.js'

// A bootcamp's rules, kept by its host: who's here, who has the board, and what each message may do. Guests ask;
// the host decides and sends everyone the result (connection.ts).

/** People in a bootcamp, its host included. */
export const LIMIT = 8
/** How long a host who lost their connection has to come back. */
export const HOST_WAIT_MS = 120_000
const NAME_MAX = 20
const SHAPES_MAX = 32
const MOVES_MAX = 600

export interface Person {
  id: string
  name: string
}

/** An arrow, or a filled square (no `dest`), drawn on the board. */
export interface Shape {
  orig: string
  dest?: string
  brush: string
}

export type StepTo = 'first' | 'prev' | 'next' | 'last'

/** What's on the board: the moves that led here, whether there are more, and what's drawn on it. */
export interface View {
  start: string
  moves: string[]
  more: boolean
  shapes: Shape[]
}

export interface Room {
  /** In the order of their seats: the host first. */
  people: Person[]
  /** Who has the board. */
  mover: string
  /** Removed by the host. */
  out: string[]
}

/** What everyone is sent. */
export type RoomState = Pick<Room, 'people' | 'mover'> & { view: View }

/** What a guest asks. `on`: the position it's for, so one that arrives late changes nothing. */
export type Ask =
  | { t: 'join'; name: string }
  | { t: 'leave' }
  | { t: 'giveBack' }
  | { t: 'move'; uci: string; on: string }
  | { t: 'step'; to: StepTo }
  | { t: 'draw'; shapes: Shape[]; on: string }

/** What the host does about it: send everyone the room, tell someone it's full or that they've been removed, or change the board. */
export type Effect = { t: 'publish' } | { t: 'full'; to: string } | { t: 'out'; to: string } | Extract<Ask, { t: 'move' | 'step' | 'draw' }> | null

export const hostOf = (room: Pick<Room, 'people'>) => room.people[0].id

/** A name as it's shown: no invisible or control characters, single spaces, not too long. */
export function cleanName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.slice(0, 200).replace(/\s+/g, ' ').replace(/[\p{C}]/gu, '').trim() : ''
  return [...name].slice(0, NAME_MAX).join('').trim() || 'Guest'
}

const SQUARE = /^[a-h][1-8]$/
const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/
const BRUSHES = ['green', 'red', 'blue', 'yellow']

export function cleanShapes(raw: unknown): Shape[] | null {
  if (!Array.isArray(raw)) return null
  return raw.slice(0, SHAPES_MAX).flatMap((s: Partial<Shape> | null) => {
    if (!s || typeof s.orig !== 'string' || !SQUARE.test(s.orig)) return []
    const brush = typeof s.brush === 'string' && BRUSHES.includes(s.brush) ? s.brush : 'green'
    return [typeof s.dest === 'string' && SQUARE.test(s.dest) ? { orig: s.orig, dest: s.dest, brush } : { orig: s.orig, brush }]
  })
}

export const createRoom = (id: string, name: string): Room => ({ people: [{ id, name: cleanName(name) }], mover: id, out: [] })

/** Gives someone here the board. */
export const passBoard = (room: Room, to: string): Room => (to !== room.mover && room.people.some((p) => p.id === to) ? { ...room, mover: to } : room)

/** Someone has gone (or, with `remove`, is put out for good); the board goes back to the host if they had it. */
export function dropPerson(room: Room, id: string, remove = false): Room {
  const host = hostOf(room)
  if (id === host || !room.people.some((p) => p.id === id)) return room
  return { people: room.people.filter((p) => p.id !== id), mover: room.mover === id ? host : room.mover, out: remove ? [...room.out, id] : room.out }
}

function nameFor(room: Room, raw: unknown): string {
  const name = cleanName(raw)
  const taken = new Set(room.people.map((p) => p.name))
  if (!taken.has(name)) return name
  for (let n = 2; ; n++) if (!taken.has(`${name} ${n}`)) return `${name} ${n}`
}

/** A message from `from` (its signature already checked): the room after it, and what the host does about it. */
export function receive(room: Room, from: string, message: unknown): { room: Room; effect: Effect } {
  const nothing = { room, effect: null }
  const m = message as Record<string, unknown> | null
  if (!m || typeof m !== 'object' || from === hostOf(room)) return nothing
  const here = room.people.some((p) => p.id === from)
  if (m.t === 'join') {
    if (room.out.includes(from)) return { room, effect: { t: 'out', to: from } }
    // Back again: the same seat.
    if (here) return { room, effect: { t: 'publish' } }
    if (room.people.length >= LIMIT) return { room, effect: { t: 'full', to: from } }
    return { room: { ...room, people: [...room.people, { id: from, name: nameFor(room, m.name) }] }, effect: { t: 'publish' } }
  }
  if (!here) return nothing
  if (m.t === 'leave') return { room: dropPerson(room, from), effect: { t: 'publish' } }
  if (room.mover !== from) return nothing
  if (m.t === 'giveBack') return { room: passBoard(room, hostOf(room)), effect: { t: 'publish' } }
  if (m.t === 'step' && (m.to === 'first' || m.to === 'prev' || m.to === 'next' || m.to === 'last')) return { room, effect: { t: 'step', to: m.to } }
  if (typeof m.on !== 'string') return nothing
  if (m.t === 'move' && typeof m.uci === 'string' && UCI.test(m.uci)) return { room, effect: { t: 'move', uci: m.uci, on: m.on } }
  if (m.t === 'draw') {
    const shapes = cleanShapes(m.shapes)
    if (shapes) return { room, effect: { t: 'draw', shapes, on: m.on } }
  }
  return nothing
}

/** The room as the host sent it, or null if any of it is wrong: its moves have to be legal. */
export function readState(message: unknown): RoomState | null {
  try {
    const { t, people, mover, view } = message as RoomState & { t: string }
    if (t !== 'state' || !Array.isArray(people) || !people.length || people.length > LIMIT) return null
    if (!people.every((p) => typeof p.id === 'string' && typeof p.name === 'string') || !people.some((p) => p.id === mover)) return null
    const shapes = cleanShapes(view.shapes)
    if (!shapes || !Array.isArray(view.moves) || view.moves.length > MOVES_MAX || !view.moves.every((u) => typeof u === 'string' && UCI.test(u))) return null
    const chess = new Chess(view.start)
    for (const u of view.moves) chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })
    return { people: people.map((p) => ({ id: p.id, name: cleanName(p.name) })), mover, view: { start: view.start, moves: view.moves, more: view.more === true, shapes } }
  } catch {
    return null
  }
}
