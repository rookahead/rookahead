import { DEFAULT_POSITION } from 'chess.js'
import type { MoveNode } from './tree'

// Opening book built from the Lichess opening list (CC0) by
// scripts/build-openings.mjs. Loaded lazily — it's ~90 KB gzipped.

export interface OpeningBook {
  isBook(fen: string): boolean
  /** "C50 Italian Game" style name if this exact position ends a named line. */
  nameAt(fen: string): string | undefined
  /** Every named opening, by name: one position each (of several, the earliest with its first code). */
  all(): NamedOpening[]
}

export interface NamedOpening extends Opening {
  fen: string
}

interface BookData {
  names: string[]
  positions: Record<string, number>
}

const key = (fen: string) => fen.split(' ').slice(0, 3).join(' ')

/** How far a position is from the starting one, roughly: the squares that differ. */
function distance(fenKey: string): number {
  const spread = (board: string) => board.split(' ')[0].replace(/\d/g, (d) => ' '.repeat(Number(d)))
  const start = spread(DEFAULT_POSITION)
  return [...spread(fenKey)].filter((c, i) => c !== start[i]).length
}

function listOpenings({ names, positions }: BookData): NamedOpening[] {
  const found = new Map<string, NamedOpening & { far: number }>()
  for (const [at, i] of Object.entries(positions)) {
    if (i < 0) continue
    const opening = { eco: names[i].slice(0, 3), name: names[i].slice(4), fen: `${at} - 0 1`, far: distance(at) }
    const had = found.get(opening.name)
    if (!had || opening.eco < had.eco || (opening.eco === had.eco && opening.far < had.far)) found.set(opening.name, opening)
  }
  return [...found.values()].map(({ eco, name, fen }) => ({ eco, name, fen })).sort((a, b) => a.name.localeCompare(b.name))
}

/** For searching: no accents, and one kind of apostrophe. */
export const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[’‘]/g, "'")
    .toLowerCase()

/** Shown before anything's searched for. */
export const POPULAR = [
  'Italian Game', 'Italian Game: Two Knights Defense', 'Italian Game: Evans Gambit', 'Ruy Lopez', 'Scotch Game', 'Vienna Game', "King's Gambit", "Petrov's Defense",
  'Sicilian Defense', 'Sicilian Defense: Najdorf Variation', 'Sicilian Defense: Dragon Variation', 'French Defense', 'Caro-Kann Defense', 'Caro-Kann Defense: Advance Variation',
  'Caro-Kann Defense: Classical Variation', 'Scandinavian Defense', 'Pirc Defense', 'Alekhine Defense', "Queen's Gambit Declined", 'Slav Defense', 'London System',
  "King's Indian Defense", 'Nimzo-Indian Defense', 'Grünfeld Defense', 'Dutch Defense', 'Englund Gambit', 'English Opening',
]

/** The openings whose name has every word (or whose code starts with it); names starting with the search come first. */
export function searchOpenings(all: NamedOpening[], search: string): NamedOpening[] {
  const text = plain(search.trim())
  if (!text) return POPULAR.flatMap((name) => all.find((o) => o.name === name) ?? [])
  const words = text.split(/\s+/)
  const hits = all.filter((o) => {
    const name = plain(o.name)
    return o.eco.toLowerCase().startsWith(text) || words.every((w) => name.includes(w))
  })
  const first = (o: NamedOpening) => plain(o.name).startsWith(text)
  return [...hits.filter(first), ...hits.filter((o) => !first(o))]
}

export function makeBook(data: BookData): OpeningBook {
  let all: NamedOpening[] | null = null
  return {
    all: () => (all ??= listOpenings(data)),
    isBook: (fen) => key(fen) in data.positions,
    nameAt: (fen) => {
      const i = data.positions[key(fen)]
      return i !== undefined && i >= 0 ? data.names[i] : undefined
    },
  }
}

let loading: Promise<OpeningBook> | null = null

export function loadOpeningBook(): Promise<OpeningBook> {
  loading ??= import('../data/openings.json').then((m) => makeBook(m.default as BookData))
  // One that didn't come is asked for again the next time.
  loading.catch(() => (loading = null))
  return loading
}

export interface Opening {
  eco: string
  name: string
}

/** The most specific named opening reached along `path` (root → current). */
export function openingOf(book: OpeningBook, path: MoveNode[]): Opening | undefined {
  for (let i = path.length - 1; i >= 0; i--) {
    const label = book.nameAt(path[i].fen)
    if (label) {
      const space = label.indexOf(' ')
      return { eco: label.slice(0, space), name: label.slice(space + 1) }
    }
  }
  return undefined
}

/**
 * The opening the last move of `path` reaches, only when it's new there: the first time a line is named,
 * or when it narrows to a variation. Repeats of the same name along the line give nothing.
 */
export function newOpeningAt(book: OpeningBook, path: MoveNode[]): string | undefined {
  const last = path[path.length - 1]
  const name = last && book.nameAt(last.fen)?.replace(/^\S+ /, '')
  if (!name) return undefined
  return name !== openingOf(book, path.slice(0, -1))?.name ? name : undefined
}
