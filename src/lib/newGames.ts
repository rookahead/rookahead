// Games on their way into a list (the Analysis board's, or a bootcamp's): made, set up, or pasted.
import { DEFAULT_POSITION, validateFen } from 'chess.js'
import type { Color } from './evaluation'
import { gameKey } from './reviewCache'
import { createTree, guessSide, mainline, treeFromPgn, type GameTree, type PgnHeaders } from './tree'

export interface NewGame {
  /** Without one it's numbered in its list: "Game 3". */
  name?: string
  kind: 'Board' | 'Game' | 'Position'
  tree: GameTree
  headers?: PgnHeaders
  orientation?: Color
  /** Neither player is you. */
  watching?: boolean
}

/** What adding games came to: the first one's id and how many, or the id of the one that's in the list already, or why not. */
export type AddResult<Id> = { first: Id; added: number } | { had: Id } | { problem: string }

/** What a game was when it was added, however it's been changed since: its link, or its moves. */
export const sourceOf = (g: NewGame): string => gameKey(g.headers ?? {}, mainline(g.tree))

/** The games a list doesn't have yet, each once, and the first it has (its id). */
export function onlyNew<Id>(games: NewGame[], list: { id: Id; from?: string }[]): { fresh: NewGame[]; had: Id | null } {
  const seen = new Set<string>()
  let had: Id | null = null
  const fresh = games.filter((g) => {
    const from = sourceOf(g)
    const same = list.find((l) => l.from === from)
    if (same) had ??= same.id
    if (same || seen.has(from)) return false
    seen.add(from)
    return true
  })
  return { fresh, had }
}

/** "Game 3", after the highest number its kind has in the list. */
export function nextName(kind: NewGame['kind'], taken: string[]): string {
  const numbers = taken.map((n) => Number(new RegExp(`^${kind} (\\d+)$`).exec(n)?.[1] ?? 0))
  return `${kind} ${Math.max(0, ...numbers) + 1}`
}

/** A name for each, numbering the ones without. */
export function nameGames(games: NewGame[], taken: string[]): (NewGame & { name: string })[] {
  const all = [...taken]
  return games.map((g) => {
    const name = g.name ?? nextName(g.kind, all)
    all.push(name)
    return { ...g, name }
  })
}

export function gameFromPgn(pgn: string): NewGame {
  const { tree, headers } = treeFromPgn(pgn)
  return { name: headers.White || headers.Black ? `${headers.White || 'White'} – ${headers.Black || 'Black'}` : undefined, kind: 'Game', tree, headers }
}

export function gameFromFen(fen: string, name?: string): NewGame {
  return { name, kind: 'Position', tree: createTree(fen), headers: fen === DEFAULT_POSITION ? undefined : { SetUp: '1', FEN: fen }, orientation: fen.split(' ')[1] === 'b' ? 'black' : 'white' }
}

/** One pasted game. `users` are your usernames, to show it from your side. Throws, saying why it can't be read. */
export function readPgn(text: string, users: (string | undefined)[] = []): NewGame {
  try {
    const side = guessSide(text, users)
    return { ...gameFromPgn(text), orientation: side ?? 'white', watching: !side }
  } catch (err) {
    throw new Error(err instanceof Error ? err.message.replace(/^Invalid PGN: /, 'Couldn’t read that PGN: ') : 'Couldn’t read that PGN.')
  }
}

/** One pasted position; the counts at a FEN's end (and more) can be left off. Throws, saying why it can't be used. */
export function readFen(text: string): NewGame {
  const parts = text.trim().split(/\s+/)
  const fen = [...parts, ...['w', '-', '-', '0', '1'].slice(parts.length - 1)].join(' ')
  const check = validateFen(fen)
  if (!check.ok) throw new Error((check.error ?? '').replace(/^Invalid FEN: /, 'That FEN can’t be used: ') || 'Couldn’t read that FEN.')
  return gameFromFen(fen)
}
