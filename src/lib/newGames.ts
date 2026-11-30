// Games on their way into a list (the Analysis board's, or a bootcamp's): made, set up, or pasted.
import { DEFAULT_POSITION, validateFen } from 'chess.js'
import type { Color } from './evaluation'
import { createTree, guessSide, treeFromPgn, type GameTree, type PgnHeaders } from './tree'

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
