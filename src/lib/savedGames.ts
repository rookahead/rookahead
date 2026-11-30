// The Analysis board's games, kept in this browser. Other tabs can have the same list open, so every change is
// made to the list as it's stored now, one game at a time, never to a copy from earlier.
import { useSyncExternalStore } from 'react'
import type { Color } from './evaluation'
import { addMove, createTree, mainline, ROOT_ID, uciToMove, type GameTree, type PgnHeaders } from './tree'

const KEY = 'rookahead.boards.v1'
export const GAMES_MAX = 60

/** A move: which one it follows (0 is the start), itself, and its clock. Side lines keep their order. */
type PackedMove = [after: number, uci: string, clock?: number]

export interface SavedGame {
  id: string
  name: string
  start: string
  moves: PackedMove[]
  /** Where it was left: 0 is the start, 1 the first of `moves`. */
  at: number
  /** The main line's length in half-moves. */
  plies: number
  orientation: Color
  headers?: PgnHeaders
  watching?: boolean
  /** Moves made on a clean board rather than a loaded game. */
  board?: boolean
  /** What it was when it was added (newGames.ts, sourceOf), so it isn't added again. */
  from?: string
  /** When it was last worked on (ms). */
  seenAt: number
}

export interface OpenGame {
  tree: GameTree
  at: string
  headers?: PgnHeaders
  orientation: Color
  watching?: boolean
  board?: boolean
}

/** A game as it's saved, all but its id and name. */
export function packGame({ tree, at, headers, orientation, watching, board }: OpenGame, seenAt = Date.now()): Omit<SavedGame, 'id' | 'name'> {
  const moves: PackedMove[] = []
  const index = new Map([[ROOT_ID, 0]])
  // A list of what's left rather than recursion: games can be hundreds of moves deep.
  const left = [...tree.nodes[ROOT_ID].children].reverse()
  while (left.length) {
    const n = tree.nodes[left.pop()!]
    const after = index.get(n.parentId!)!
    moves.push(n.clock === undefined ? [after, n.uci!] : [after, n.uci!, n.clock])
    index.set(n.id, moves.length)
    left.push(...[...n.children].reverse())
  }
  const some = headers && Object.keys(headers).length ? headers : undefined
  return { start: tree.nodes[ROOT_ID].fen, moves, at: index.get(at) ?? 0, plies: mainline(tree).length - 1, orientation, headers: some, watching: watching || undefined, board: board || undefined, seenAt }
}

/** Throws when it can't be played through. */
export function unpackGame(saved: SavedGame): OpenGame {
  let tree = createTree(saved.start)
  const ids = [ROOT_ID]
  for (const [after, uci, clock] of saved.moves) {
    const next = addMove(tree, ids[after], uciToMove(uci), clock === undefined ? undefined : { clock })
    if (!next) throw new Error(`Can’t play ${uci}`)
    tree = next.tree
    ids.push(next.nodeId)
  }
  return { tree, at: ids[saved.at] ?? ROOT_ID, headers: saved.headers, orientation: saved.orientation, watching: saved.watching, board: saved.board }
}

const defaultStorage = (): Storage | undefined => {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage
  } catch {
    return undefined
  }
}

const listeners = new Set<() => void>()
/** The list while it can't be stored (storage blocked or full), for this visit. */
let unstored: SavedGame[] | null = null
let last: { raw: string | null; games: SavedGame[] } = { raw: null, games: [] }

const isGame = (g: SavedGame | null): g is SavedGame => typeof g?.id === 'string' && typeof g.name === 'string' && typeof g.start === 'string' && Array.isArray(g.moves)

/** The list, oldest first: the same one until something in it changes. */
export function savedGames(storage = defaultStorage()): SavedGame[] {
  if (unstored) return unstored
  try {
    const raw = storage?.getItem(KEY) ?? null
    if (raw !== last.raw) {
      const parsed: unknown = JSON.parse(raw ?? '[]')
      last = { raw, games: Array.isArray(parsed) ? parsed.filter(isGame) : [] }
    }
    return last.games
  } catch {
    return (last = { raw: null, games: [] }).games
  }
}

function store(games: SavedGame[], storage: Storage | undefined) {
  try {
    if (!storage) throw new Error('No storage')
    storage.setItem(KEY, JSON.stringify(games))
    unstored = null
  } catch {
    unstored = games
  }
  listeners.forEach((l) => l())
}

/** A clean board's own name: these make room when the list is full. */
const isPlain = (g: SavedGame) => Boolean(g.board) && /^Board \d+$/.test(g.name)

/** The same moves, left at the same place: nothing to save again. */
export function sameGame(a: Omit<SavedGame, 'id' | 'name'>, b: Omit<SavedGame, 'id' | 'name'>): boolean {
  const key = (g: typeof a) => JSON.stringify([g.start, g.moves, g.at, g.orientation, g.watching ?? false, g.board ?? false, Object.entries(g.headers ?? {}).sort()])
  return key(a) === key(b)
}

/**
 * Adds games to the end of the list and gives back their ids. A full list drops the clean boards left longest ago
 * (never `keep`, the one open, nor anything loaded, set up or renamed); if that isn't enough, null and no change.
 */
export function addSaved(games: Omit<SavedGame, 'id'>[], keep: string | null = null, storage = defaultStorage()): string[] | null {
  const now = savedGames(storage)
  const over = now.length + games.length - GAMES_MAX
  let kept = now
  if (over > 0) {
    const out = new Set(now.filter((g) => isPlain(g) && g.id !== keep).sort((a, b) => a.seenAt - b.seenAt).slice(0, over).map((g) => g.id))
    if (out.size < over) return null
    kept = now.filter((g) => !out.has(g.id))
  }
  const added = games.map((g) => ({ ...g, id: crypto.randomUUID() }))
  store([...kept, ...added], storage)
  return added.map((g) => g.id)
}

/** Changes one game. One that's gone (removed in another tab) stays gone. */
export function updateSaved(id: string, patch: Partial<Omit<SavedGame, 'id'>>, storage = defaultStorage()): void {
  const now = savedGames(storage)
  if (now.some((g) => g.id === id)) store(now.map((g) => (g.id === id ? { ...g, ...patch } : g)), storage)
}

export const removeSaved = (id: string, storage = defaultStorage()): void => store(savedGames(storage).filter((g) => g.id !== id), storage)

function subscribe(l: () => void): () => void {
  const other = (e: StorageEvent) => (e.key === KEY || e.key === null) && l()
  listeners.add(l)
  window.addEventListener('storage', other)
  return () => {
    listeners.delete(l)
    window.removeEventListener('storage', other)
  }
}

export const useSavedGames = (): SavedGame[] => useSyncExternalStore(subscribe, () => savedGames())
