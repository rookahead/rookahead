import { Chess } from 'chess.js'
import type { MoveClass } from './classify'
import { winPercent } from './evaluation'
import type { Post, PostKind } from './feed'
import { levelInfo } from './levels'
import type { SharedGame } from './share'

// What a post shows of its game: its positions, the moments worth stopping at, and the three facts under it.

export interface Position {
  fen: string
  /** The move that led to it; none at the start. */
  from?: string
  to?: string
  san?: string
  /** What it took off its square, for playing it again; none for en passant. */
  captured?: string
  cls?: MoveClass
  /** "11. Qxh7+", "9… b5". */
  label?: string
}

const read = new WeakMap<SharedGame, Position[]>()

/** Every position of the game, the start first. */
export function positionsOf(game: SharedGame): Position[] {
  let list = read.get(game)
  if (!list) {
    const chess = new Chess(game.startFen)
    list = [{ fen: game.startFen }]
    game.moves.forEach((uci, i) => {
      const number = chess.moveNumber()
      const m = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
      list!.push({
        fen: chess.fen(),
        from: m.from,
        to: m.to,
        san: m.san,
        captured: m.isEnPassant() ? undefined : m.captured,
        cls: game.review?.classes[i],
        label: `${number}${m.color === 'w' ? '.' : '…'} ${m.san}`,
      })
    })
    read.set(game, list)
  }
  return list
}

/** A stretch of the game: from one position to the move it's about. */
export interface Moment {
  from: number
  to: number
  /** Its verdict, when that's worth marking. */
  grade?: MoveClass
}

const WEIGHT: Partial<Record<MoveClass, number>> = { brilliant: 4, great: 3, blunder: 2, mistake: 1, miss: 1 }
/** The moments before the game's end. */
const MOMENTS = 3
/** Moves played up to each. */
const LEAD = 4

/** The game's big moments in order, the end always the last: the moves that stood out, by verdict and then by how much they swung it. */
export function momentsOf(game: SharedGame): Moment[] {
  const last = game.moves.length
  const { classes = [], scores = [] } = game.review ?? {}
  const swing = (ply: number) => (scores[ply] && scores[ply - 1] ? Math.abs(winPercent(scores[ply]) - winPercent(scores[ply - 1])) : 0)
  const big: number[] = []
  const found = classes
    .map((c, i) => ({ ply: i + 1, weight: WEIGHT[c] ?? 0 }))
    .filter((m) => m.weight && m.ply < last)
    .sort((a, b) => b.weight - a.weight || swing(b.ply) - swing(a.ply))
  // Not two on top of each other: a blunder and the move that punished it are one moment.
  for (const { ply } of found) if (big.length < MOMENTS && big.every((b) => Math.abs(b - ply) > 1)) big.push(ply)
  let before = 0
  return [...big.sort((a, b) => a - b), last].map((to) => {
    const m: Moment = { from: Math.max(before, to - LEAD), to }
    const cls = classes[to - 1]
    if (cls && WEIGHT[cls]) m.grade = cls
    before = to
    return m
  })
}

/** An opening's name in a word or two: "Dutch Defense: Leningrad Variation" is "Dutch", "Queen's Gambit Declined" "Queen's Gambit". */
export const shortOpening = (name: string) =>
  name
    .split(/[:,]/)[0]
    .trim()
    .replace(/ (Defen[cs]e|Game|Opening|Declined|Accepted)$/, '')

export type Tile = [value: string, label: string]

/** The three facts under a post, or as many as are known. */
export function tilesOf({ kind, facts: f, ply, game }: Pick<Post, 'kind' | 'facts' | 'ply' | 'game'>): Tile[] {
  const tiles: Tile[] = []
  const accuracy: Tile[] = f.accuracy === undefined ? [] : [[f.accuracy.toFixed(1), 'Accuracy']]
  if (kind === 'cassie') {
    if (f.level) tiles.push([String(f.level), 'Level'], [String(levelInfo(f.level).rating), 'Rating'])
    return [...tiles, ...(accuracy.length ? accuracy : [[String(movesIn(game)), 'Moves'] as Tile])]
  }
  if (f.opening) tiles.push([shortOpening(f.opening), 'Opening'])
  if (kind === 'legendary') {
    const label = positionsOf(game)[ply!]?.label
    if (label) tiles.push([/^\d+/.exec(label)![0], 'Move'])
    if (f.rating) tiles.push([String(Math.round(f.rating)), 'Opponent'])
    return tiles
  }
  tiles.push(...accuracy)
  if (f.change) tiles.push([`${f.change > 0 ? '+' : '−'}${Math.abs(f.change)}`, f.speed ?? 'Rating'])
  else if (f.time && f.speed) tiles.push([f.time, f.speed])
  return tiles
}

/** How long it was, as people count: a move each. */
export const movesIn = (game: SharedGame) => Math.ceil(game.moves.length / 2)

export const headline = (kind: PostKind, game: SharedGame) => (kind === 'legendary' ? 'Found a Legendary move' : kind === 'cassie' ? 'Beat Cassie' : `Won in ${movesIn(game)} moves`)

/** Who they beat, as the game has them. */
export function opponentOf(game: SharedGame): { name: string; rating: string } {
  const them = game.orientation === 'white' ? 'Black' : 'White'
  return { name: game.headers[them] || 'Opponent', rating: game.headers[`${them}Elo`] ?? '' }
}
