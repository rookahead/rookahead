import { Chess } from 'chess.js'
import { SACRIFICES, type MoveClass } from './classify'
import { timeText } from './clock'
import { winPercent } from './evaluation'
import type { Facts, Part, Post, PostKind } from './feed'
import { levelInfo } from './levels'
import type { Medal } from './medals'
import type { SharedGame } from './share'
import { YEAR } from './year'

// What a post shows of its game: its positions, the moves it plays, and the three facts under it.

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

const WEIGHT: Partial<Record<MoveClass, number>> = { legendary: 5, brilliant: 4, great: 3, blunder: 2, mistake: 1, miss: 1 }

/** The move the game is best known by: the loudest verdict, then the one that swung it most. None when nothing stood out. */
export function bigMove(game: SharedGame): number | null {
  const { classes = [], scores = [] } = game.review ?? {}
  const swing = (ply: number) => (scores[ply] && scores[ply - 1] ? Math.abs(winPercent(scores[ply]) - winPercent(scores[ply - 1])) : 0)
  const found = classes.map((c, i) => ({ ply: i + 1, weight: WEIGHT[c] ?? 0 })).filter((m) => m.weight)
  return found.sort((a, b) => b.weight - a.weight || swing(b.ply) - swing(a.ply))[0]?.ply ?? null
}

/** What a post plays, from one position to another: its one move, its clip, or the whole game. */
export const spanOf = (game: SharedGame, { ply, clip }: Part): [from: number, to: number] => (ply ? [ply - 1, ply] : (clip ?? [0, game.moves.length]))

/** The verdict on the board after a move: the one move's own, whatever it is; going by, only one that stands out. */
export function markOf(game: SharedGame, part: Part, ply: number): MoveClass | undefined {
  const cls = positionsOf(game)[ply]?.cls
  return cls && (part.ply === ply || WEIGHT[cls]) ? cls : undefined
}

/** An opening's name in a word or two: "Dutch Defense: Leningrad Variation" is "Dutch", "Queen's Gambit Declined" "Queen's Gambit". */
export const shortOpening = (name: string) =>
  name
    .split(/[:,]/)[0]
    .trim()
    .replace(/ (Defen[cs]e|Game|Opening|Declined|Accepted)$/, '')

export type Tile = [value: string, label: string]
const signed = (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(n)}`

/** The three facts under a post, or as many as are known. */
export function tilesOf({ kind, facts: f, ply, game }: { kind: PostKind; facts: Facts; ply: number | null; game: SharedGame | null }): Tile[] {
  const tiles: Tile[] = []
  // Cassie's line is there instead.
  if (kind === 'rewind') return []
  if (kind === 'milestone' || !game) {
    if (f.what === 'streak') return [[String(f.n), 'Days'], ...(f.own ? [[String(f.own), 'Level'] as Tile] : [])]
    if (f.what === 'wins') return [[f.n!.toLocaleString('en-US'), 'Wins']]
    if (f.what === 'legendary') return [[String(f.n), 'Brilliant']]
    if (f.what === 'xp') return [...(f.xp ? [[f.xp.toLocaleString('en-US'), 'XP'] as Tile] : []), ...(f.own ? [[String(f.own), 'Level'] as Tile] : [])]
    return [[String(f.n), f.speed ?? 'Rating'], ...(f.change ? [[signed(f.change), 'This week'] as Tile] : [])]
  }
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
  if (f.change) tiles.push([signed(f.change), f.speed ?? 'Rating'])
  else if (f.time && f.speed) tiles.push([timeText(f.time), f.speed])
  return tiles
}

/** How long it was, as people count: a move each. */
export const movesIn = (game: SharedGame) => Math.ceil(game.moves.length / 2)

/** How it went for whoever posted it; null when the game doesn't say. */
export function resultOf(game: SharedGame): 'win' | 'loss' | 'draw' | null {
  const said = game.headers.Result
  if (said === '1/2-1/2') return 'draw'
  if (said !== '1-0' && said !== '0-1') return null
  return (said === '1-0') === (game.orientation === 'white') ? 'win' : 'loss'
}

const PLACE = ['First', 'Second', 'Third']

/** What a post is, when it has no title of its own. */
export function headline(kind: PostKind, game: SharedGame | null, f: Facts = {}, ply: number | null = null): string {
  if (kind === 'legendary') return game && ply && positionsOf(game)[ply]?.cls === 'legendary' ? 'Found a Legendary move' : 'Found a Brilliant move'
  if (kind === 'rewind') return `My ${YEAR} rewind`
  if (kind === 'milestone' || !game) {
    if (f.what === 'streak') return `${f.n} days in a row`
    if (f.what === 'wins') return `Won ${f.n!.toLocaleString('en-US')} games`
    if (f.what === 'legendary') return `${f.n} Brilliant moves`
    if (f.what === 'xp') return `${PLACE[f.n! - 1] ?? `Number ${f.n}`} in XP this week`
    return `Reached ${f.n}${f.speed ? ` in ${f.speed.toLowerCase()}` : ''}`
  }
  const how = resultOf(game)
  if (kind === 'cassie') return how === 'loss' ? 'Lost to Cassie' : how === 'draw' ? 'Drew with Cassie' : 'Beat Cassie'
  return `${how === 'loss' ? 'Lost' : how === 'draw' ? 'Drew' : how === 'win' ? 'Won' : 'A game'} in ${movesIn(game)} moves`
}

/** The medals its game earned whoever posted it, the rarest first, as your own games have them. */
export function medalsOf(game: SharedGame | null): Medal[] {
  if (!game) return []
  const all = positionsOf(game)
  const mine = game.orientation === 'white' ? 'w' : 'b'
  const theirs = all.slice(1).filter((_, i) => all[i].fen.split(' ')[1] === mine)
  const legendary = theirs.map((p) => p.cls !== undefined && SACRIFICES.has(p.cls))
  const medals: Medal[] = []
  if (legendary.some((l, i) => l && legendary[i + 1])) medals.push('backToBack')
  if (legendary.includes(true)) medals.push('legendary')
  if (all[all.length - 1].san?.endsWith('#')) medals.push('checkmate')
  return medals
}

/** A milestone's number, and the words under it. */
export function mileOf({ what, n, speed }: Facts): [number: string, words: string] {
  if (what === 'xp') return [`#${n}`, 'In XP this week']
  if (what === 'streak') return [String(n), 'Days in a row']
  if (what === 'wins') return [n!.toLocaleString('en-US'), 'Games won']
  if (what === 'legendary') return [String(n), 'Brilliant moves']
  return [String(n), speed ? `${speed} rating` : 'Rating']
}

/** What it's called on the feed. */
export const titleOf = (p: Pick<Post, 'kind' | 'title' | 'facts'> & { game: SharedGame | null; ply?: number | null }) => p.title || headline(p.kind, p.game, p.facts, p.ply)

/** Who they played, as the game has them. */
export function opponentOf(game: SharedGame): { name: string; rating: string } {
  const them = game.orientation === 'white' ? 'Black' : 'White'
  return { name: game.headers[them] || 'Opponent', rating: game.headers[`${them}Elo`] ?? '' }
}
