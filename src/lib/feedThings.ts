import { useMemo } from 'react'
import { useLegendaryMoves, type LegendaryEntry } from '../hooks/useLegendaryMoves'
import type { PostKind, Sharing } from './feed'
import { howItEnded, ratingAfter, ratingBefore } from './homeGames'
import { loadGames, type PlayedGame } from './games'
import { dayLabel, finalPosition, type MyGame } from './myGames'
import { loadOpeningBook, openingOf } from './openings'
import type { CachedReview } from './reviewCache'
import { decodeSaved, encodeShare, toSharedGame, type SharedGame } from './share'
import { SPEED_LABEL, speedOf } from './speed'
import { addLine, createTree, mainline, ROOT_ID, treeFromPgn } from './tree'

// What you could share on the feed: your Legendary moves, the games you've won and had reviewed, and beating Cassie.

/** The latest ones the share window lists. */
export const THINGS = 12
/** A shorter game than this isn't much to watch. */
const MIN_PLIES = 8

export interface Thing {
  key: string
  kind: PostKind
  title: string
  sub: string
  game: MyGame
  review?: CachedReview
  /** A Legendary move's. */
  move?: LegendaryEntry
  level?: number
  /** The position to picture it by. */
  fen: string
  lastMove?: [string, string]
}

/** What it's shared under: the game's own key is its address on Chess.com or Lichess, which stays yours. */
export function hashed(key: string): string {
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let i = 0; i < key.length; i++) {
    const c = key.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (b >>> 0).toString(16).padStart(8, '0') + (a >>> 0).toString(16).padStart(8, '0')
}

const them = (g: MyGame) => (g.color === 'white' ? g.black : g.white)

/** Everything of yours that could be shared and hasn't been, the latest first. */
export function thingsFrom(games: MyGame[], reviews: Record<string, CachedReview>, moves: LegendaryEntry[], played: PlayedGame[], shared: string[]): Thing[] {
  const levels = new Map(played.map((p) => [`${p.endedAt}:${p.color}`, p]))
  const things: Thing[] = moves.map((m) => ({
    key: hashed(`${m.game.key}#${m.ply}`),
    kind: 'legendary',
    title: 'Legendary move',
    sub: `vs ${them(m.game).name} · ${dayLabel(m.game.endedAt)}`,
    game: m.game,
    review: m.review,
    move: m,
    fen: m.fen,
    lastMove: [m.from, m.to],
  }))
  for (const game of games) {
    if (game.result !== 'win' || game.moves * 2 < MIN_PLIES) continue
    const review = reviews[game.key]
    const accuracy = review?.accuracy[game.color]
    const day = dayLabel(game.endedAt)
    const base = { key: hashed(game.key), game, review }
    // Positions are read off the game only for the ones listed (below).
    if (game.source === 'rookahead') {
      const p = levels.get(`${game.endedAt}:${game.color}`)
      // A win she was made to take moves back for, or that came with hints, isn't one to show off. The coach plays her best and helps.
      if (!p || p.takebacks || p.hints || /^\[(?:White|Black) "Coach\b/m.test(p.pgn)) continue
      things.push({ ...base, kind: 'cassie', title: 'Beat Cassie', sub: `Level ${p.level} · ${day}`, level: p.level, fen: '' })
    } else if (review && accuracy != null) things.push({ ...base, kind: 'game', title: `Beat ${them(game).name}`, sub: `${accuracy.toFixed(1)} accuracy · ${day}`, fen: '' })
  }
  const done = new Set(shared)
  return things
    .filter((t) => !done.has(t.key))
    .sort((a, b) => b.game.endedAt - a.game.endedAt)
    .slice(0, THINGS)
    .flatMap((t) => {
      if (t.fen) return [t]
      const final = finalPosition(t.game)
      return final ? [{ ...t, fen: final.fen, lastMove: final.lastMove }] : []
    })
}

export function useThings(games: MyGame[], reviews: Record<string, CachedReview>, shared: string[] | null) {
  const { moves, loading } = useLegendaryMoves(games, reviews)
  return useMemo(() => (shared && !loading ? thingsFrom(games, reviews, moves, loadGames(), shared) : null), [games, reviews, moves, loading, shared])
}

/** The game as the feed gets it: your Rookahead name in place of the one you played under, and no link to where it was played. */
export function forFeed(shared: SharedGame, game: MyGame, username: string, opponent: string): SharedGame {
  const [own, other] = game.color === 'white' ? (['White', 'Black'] as const) : (['Black', 'White'] as const)
  const headers = { ...shared.headers, [own]: username, [other]: opponent }
  delete headers.Link
  // It says who won by name.
  const ended = howItEnded(game)
  delete headers.Termination
  if (ended && game.result === 'win') headers.Termination = `${username} won ${ended}`
  return { ...shared, headers, orientation: game.color }
}

/** What goes up for it, but for your words; null when its game can't be read. */
export async function sharing(t: Thing, all: MyGame[], username: string): Promise<Omit<Sharing, 'say'> | null> {
  const saved = t.review ? await decodeSaved(t.review.token) : null
  let shared = saved
  if (!shared) {
    try {
      const { tree, headers } = treeFromPgn(t.game.pgn)
      shared = toSharedGame(mainline(tree), headers, t.game.color, null)
    } catch {
      return null
    }
  }
  const opponent = them(t.game)
  // A Legendary post names nobody, so its game doesn't either.
  const token = await encodeShare(forFeed(shared, t.game, username, t.kind === 'legendary' ? 'Opponent' : t.kind === 'cassie' ? 'Cassie' : opponent.name))
  const accuracy = saved?.review ? t.review?.accuracy[t.game.color] : null
  const facts: Sharing['facts'] = {}
  if (t.kind === 'cassie') facts.level = t.level
  else {
    const line = mainline(addLine(createTree(shared.startFen), ROOT_ID, shared.moves).tree)
    facts.opening = openingOf(await loadOpeningBook(), line)?.name.slice(0, 60)
  }
  if (t.kind === 'legendary') facts.rating = opponent.rating
  else if (accuracy != null) facts.accuracy = Math.round(accuracy * 10) / 10
  if (t.kind === 'game') {
    const speed = speedOf(t.game.time, t.game.source)
    const [from, to] = [ratingBefore(t.game, all), ratingAfter(t.game)]
    if (from != null && to != null && to !== from) facts.change = to - from
    if (speed !== 'untimed') facts.speed = SPEED_LABEL[speed]
    if (speed !== 'untimed') facts.time = t.game.time.slice(0, 12)
  }
  return { kind: t.kind, key: t.key, token, ply: t.move?.ply ?? null, facts }
}
