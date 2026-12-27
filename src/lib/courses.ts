import { Chess } from 'chess.js'
import type { Color } from './evaluation'

// The openings you can learn (/openings): the list, and how a course is played through. A course is some twenty short lines in
// chapters, one for each way the other side answers; its words and moves are in lib/courses/ (index.ts has them all).

/** An opening on the list. */
export interface Opening {
  /** Its address: /openings/<id>. */
  id: string
  name: string
  about: string
  /** The moves that make it. */
  moves: string
  /** The side you play. */
  side: Color
  /** Its course's lines; 0 while it's still to come. */
  lines: number
  /**
   * The Lichess ratings it suits: where people playing it score about half the points or more against someone of their own
   * rating (Maia-3, which knows 600 to 2500 well enough to say).
   */
  rating?: [from: number, to: number]
}

export const OPENINGS: Opening[] = [
  { id: 'evans-gambit', name: 'Evans Gambit', about: 'Give a pawn, get a wild attack.', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4', side: 'white', lines: 33, rating: [1000, 2500] },
  { id: 'giuoco-piano', name: 'Giuoco Piano', about: 'The name means quiet. The attack isn’t.', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3', side: 'white', lines: 32, rating: [600, 2500] },
  { id: 'scotch-game', name: 'Scotch Game', about: 'Open the middle right away.', moves: 'e4 e5 Nf3 Nc6 d4', side: 'white', lines: 25, rating: [600, 2500] },
  { id: 'jobava-london', name: 'Jobava London', about: 'Quick knight, quick bishop, quick attack.', moves: 'd4 d5 Nc3 Nf6 Bf4', side: 'white', lines: 32, rating: [600, 2500] },
  { id: 'caro-kann', name: 'Caro-Kann', about: 'Solid as a rock. Let them overdo it.', moves: 'e4 c6 d4 d5', side: 'black', lines: 34, rating: [600, 2500] },
]

export type OpeningSort = 'ours' | 'name' | 'low' | 'high'

/** What the list is narrowed to, and its order. */
export interface OpeningSearch {
  find: string
  side: Color | 'both'
  /** Only those you're part way through: the caller gives them. */
  studying: boolean
  sort: OpeningSort
}

export const ALL_OPENINGS: OpeningSearch = { find: '', side: 'both', studying: false, sort: 'name' }

const plain = (text: string) => text.toLowerCase().replace(/\d+\.+/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim()

/** The openings that fit: every word looked for is in its name, what it's about, its family or its moves. By rating, one without any goes last. */
export function searchOpenings({ find, side, sort }: OpeningSearch, courses: Record<string, Pick<Course, 'chips'>>, all = OPENINGS): Opening[] {
  const words = plain(find).split(' ').filter(Boolean)
  const fits = all.filter((o) => {
    const text = plain([o.name, o.about, o.moves, o.side, ...(courses[o.id]?.chips ?? [])].join(' '))
    return (side === 'both' || o.side === side) && words.every((w) => text.includes(w))
  })
  if (sort === 'name') return fits.sort((a, b) => a.name.localeCompare(b.name))
  if (sort === 'low') return fits.sort((a, b) => (a.rating?.[0] ?? Infinity) - (b.rating?.[0] ?? Infinity) || (a.rating?.[1] ?? 0) - (b.rating?.[1] ?? 0))
  if (sort === 'high') return fits.sort((a, b) => (b.rating?.[1] ?? 0) - (a.rating?.[1] ?? 0) || (b.rating?.[0] ?? 0) - (a.rating?.[0] ?? 0))
  return fits
}

export interface CourseLine {
  /** Kept with your progress, so it never changes. */
  id: string
  name: string
  /** Its moves after the opening's own, ending on yours. */
  moves: string
  /** What the coach says once it's played. */
  end: string
}

export interface Chapter {
  name: string
  about: string
  /** The moves after the opening's own that lead to it, for its picture. */
  at: string
  lines: CourseLine[]
}

/** A picture on the page: the moves after the opening's own, and an arrow. */
export interface Scene {
  title: string
  text: string
  at: string
  arrow: [string, string]
}

export interface Course {
  id: string
  says: string
  chips: string[]
  facts: [string, string][]
  why: [string, string][]
  ideas: Scene[]
  chapters: Chapter[]
  /** `line`: the one it's played in. */
  traps: (Scene & { line: string })[]
  famous: { title: string; when: string; text: string; moves: string }[]
  story: [string, string][]
  asked: [string, string][]
  /** The coach's word before each of your moves: the opening's own, in order, then by the moves since. */
  first: string[]
  words: Record<string, string>
  /** By position (posKey), the moves the engine finds about as good as the course's, and the ones that are only a little worse. */
  tried: Record<string, [good: string, soft: string]>
}

export interface PlayedLine extends CourseLine {
  /** Its chapter, from 0. */
  chapter: number
  /** All its moves from the start, as SAN. */
  all: string[]
}

export const openingById = (id: string | null) => OPENINGS.find((o) => o.id === id)

/** Its course's lines in order, each with all its moves. */
export function linesOf(opening: Opening, course: Course): PlayedLine[] {
  return course.chapters.flatMap((c, chapter) => c.lines.map((l) => ({ ...l, chapter, all: `${opening.moves} ${l.moves}`.split(' ') })))
}

/** A position whichever way it was reached: the pieces and whose move it is. */
export const posKey = (fen: string) => fen.split(' ').slice(0, 2).join(' ')

/** The position (posKey) before each of a line's moves. Kept, since playing a whole course through takes a moment on a phone. */
const seen = new Map<string, string[]>()
function positionsOf(all: string[]): string[] {
  const moves = all.join(' ')
  let keys = seen.get(moves)
  if (!keys) {
    const chess = new Chess()
    keys = all.map((san) => {
      const key = posKey(chess.fen())
      chess.move(san)
      return key
    })
    seen.set(moves, keys)
  }
  return keys
}

/** Whether it's this side's turn before a line's move, counted from 0. */
const turnOf = (side: Color, ply: number) => ply % 2 === (side === 'white' ? 0 : 1)

/** What the coach says at each position you move in. */
export function coachWords(opening: Opening, course: Course): Map<string, string> {
  const words = new Map<string, string>()
  const stem = opening.moves.split(' ').length
  for (const line of linesOf(opening, course)) {
    positionsOf(line.all).forEach((key, ply) => {
      if (!turnOf(opening.side, ply)) return
      const said = ply < stem ? course.first[Math.floor(ply / 2)] : course.words[line.all.slice(stem, ply).join(' ')]
      if (said && !words.has(key)) words.set(key, said)
    })
  }
  return words
}

/** How far you are: 1 once a line has been played, 2 once it's been played from memory without a slip. */
export type LineState = 1 | 2
export type OpeningProgress = Record<string, LineState>

/** Where a line is kept in it. */
export const lineKey = (course: string, line: string) => `${course}/${line}`

export function courseState(progress: OpeningProgress | undefined, course: Course) {
  const ids = course.chapters.flatMap((c) => c.lines.map((l) => l.id))
  const at = (id: string) => progress?.[lineKey(course.id, id)]
  return {
    of: at,
    begun: ids.some(at),
    known: ids.filter((id) => at(id) === 2).length,
    total: ids.length,
    /** The line to go on with: the first you don't know yet (the first of all once you know them all). */
    next: ids.find((id) => at(id) !== 2) ?? ids[0],
  }
}

/** The line after this one that you don't know yet, coming round to it last; undefined once you know them all. */
export function nextUnknown(progress: OpeningProgress | undefined, course: Course, after: string): string | undefined {
  const ids = course.chapters.flatMap((c) => c.lines.map((l) => l.id))
  const from = ids.indexOf(after)
  return ids.map((_, i) => ids[(from + 1 + i) % ids.length]).find((id) => progress?.[lineKey(course.id, id)] !== 2)
}

/** How many moves at a line's start you've met in lines already played: they're played for you. It always leaves you the last move. */
export function metMoves(lines: PlayedLine[], line: PlayedLine, side: Color, played: (id: string) => boolean): number {
  const met = new Set<string>()
  for (const other of lines) {
    if (other.id === line.id || !played(other.id)) continue
    for (const key of positionsOf(other.all)) met.add(key)
  }
  for (const [ply, key] of positionsOf(line.all).entries()) if (turnOf(side, ply) && (!met.has(key) || ply + 2 >= line.all.length)) return ply
  return 0
}

/** What the coach says about a move that isn't the course's. */
export function wrongWords(course: Course, fen: string, uci: string): string {
  const tried = course.tried[posKey(fen)]
  if (!tried) return 'Not in this opening.'
  if (tried[0].split(' ').includes(uci)) return 'Good move, but not this opening.'
  return tried[1].split(' ').includes(uci) ? 'That lets them off easy.' : 'That one hurts you. Not good..'
}
