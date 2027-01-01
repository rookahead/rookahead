import { useEffect, useMemo } from 'react'
import { useLegendaryMoves, type LegendaryEntry } from '../hooks/useLegendaryMoves'
import { useAccount } from './account'
import { CLASS_INFO } from './classify'
import { CLIP_MAX, type Facts, type MileKind, type Part, type PostKind, type Sharing } from './feed'
import { winsSince } from './coins'
import { bigMove, headline } from './feedGame'
import { howItEnded, ratingAfter, ratingBefore } from './homeGames'
import { loadGames, type PlayedGame } from './games'
import { levelInfo } from './levels'
import { legendaryMoves } from './legendary'
import { useYourRatings } from './lichessRatings'
import { legendaryMilestone, mondayOf, placeMilestone, placeOf, ratingMilestones, saidOf, streakMilestone, winsMilestone, type Milestone, type Place } from './milestones'
import { dayLabel, finalPosition, type MyGame } from './myGames'
import { loadOpeningBook, openingOf } from './openings'
import { usePlayers } from './players'
import { localDayNumber } from './puzzles'
import { loadProgress, visitStreak } from './puzzleStore'
import type { CachedReview } from './reviewCache'
import { decodeSaved, encodeShare, toSharedGame, type SharedGame } from './share'
import { SPEED_LABEL, speedOf } from './speed'
import { useStoreVersion } from './syncBus'
import { addLine, createTree, mainline, ROOT_ID, treeFromPgn } from './tree'
import { levelAt } from './xp'
import { YEAR, type Year } from './year'
import { packCard, type Card, type CardId } from './yearPost'

// What you could share on the feed: your Brilliant moves, the games you've won and had reviewed, beating Cassie, and
// milestones; and any game of yours, from where it ended or was reviewed.

/** The latest ones the feed's own window lists. */
export const THINGS = 12
/** A shorter game than this isn't much to watch. */
const MIN_PLIES = 8

export interface Thing {
  key: string
  kind: PostKind
  title: string
  sub: string
  at: number
  /** What Cassie says of it. */
  said: string
  /** A milestone's. */
  facts?: Facts
  /** A rewind's. */
  card?: Card
  /** The rest have a game. */
  game?: MyGame
  review?: CachedReview
  /** A Brilliant move's. */
  ply?: number
  level?: number
  /** The position to picture it by. */
  fen?: string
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

/** The game against Cassie as it was kept, by its row in your games. */
const playedOf = (game: MyGame, played: PlayedGame[]) => played.find((p) => p.endedAt === game.endedAt && p.color === game.color)

/** A game of yours to share; null for one there's little to show of: a very short one, one with the coach (who plays her
 * best and helps), or a win Cassie was made to take moves back for, or that came with hints. */
export function gameThing(game: MyGame, review: CachedReview | undefined, played: PlayedGame[]): Thing | null {
  if (game.moves * 2 < MIN_PLIES) return null
  const day = dayLabel(game.endedAt)
  const base = { key: hashed(game.key), game, review, at: game.endedAt }
  if (game.source === 'rookahead') {
    const p = playedOf(game, played)
    if (!p || p.coach || /^\[(?:White|Black) "Coach\b/m.test(p.pgn) || (p.result === 'win' && (p.takebacks || p.hints))) return null
    return { ...base, kind: 'cassie', title: 'Beat Cassie', sub: `Level ${p.level} · ${day}`, said: 'You beat me. Go on, tell everyone.', level: p.level }
  }
  const accuracy = review?.accuracy[game.color]
  return { ...base, kind: 'game', title: `Beat ${them(game).name}`, sub: accuracy == null ? day : `${accuracy.toFixed(1)} accuracy · ${day}`, said: '' }
}

const legendaryThing = (m: LegendaryEntry, latest: boolean): Thing => ({
  key: hashed(`${m.game.key}#${m.ply}`),
  kind: 'legendary',
  title: m.cls === 'legendary' ? 'Legendary move' : 'Brilliant move',
  sub: `vs ${them(m.game).name} · ${dayLabel(m.game.endedAt)}`,
  at: m.game.endedAt,
  said: latest ? `A ${CLASS_INFO[m.cls].label} move, and nobody saw it. Let’s fix that.` : `An older one. Still ${CLASS_INFO[m.cls].label}.`,
  game: m.game,
  review: m.review,
  ply: m.ply,
  fen: m.fen,
  lastMove: [m.from, m.to],
})

const MILE_TITLE: Partial<Record<MileKind, (n: number) => string>> = {
  xp: () => 'XP ranking',
  streak: (n) => `${n} days in a row`,
  wins: (n) => `Won ${n.toLocaleString('en-US')} games`,
  legendary: (n) => `${n} Brilliant moves`,
}
export const mileThing = ({ key, at, facts }: Milestone): Thing => ({
  key: hashed(key),
  kind: 'milestone',
  title: MILE_TITLE[facts.what!]?.(facts.n!) ?? `Reached ${facts.n}`,
  sub: facts.what === 'xp' ? `#${facts.n} this week` : facts.what === 'wins' ? 'Lichess' : [facts.speed, dayLabel(at)].filter(Boolean).join(' · '),
  at,
  said: saidOf(facts),
  facts,
})

/** A card of your year, shared from the year itself (pages/Year.tsx). */
export const rewindThing = (id: CardId, year: Year): Thing => ({
  key: hashed(`rewind#${YEAR}#${year.site}#${year.name.toLowerCase()}#${id}`),
  kind: 'rewind',
  title: `Your ${YEAR} rewind`,
  sub: '',
  at: Date.now(),
  said: '',
  card: { id, year },
})

export interface Yours {
  games: MyGame[]
  reviews: Record<string, CachedReview>
  /** Newest first. */
  moves: LegendaryEntry[]
  played: PlayedGame[]
  milestones: Milestone[]
}

const newest = (a: Thing, b: Thing) => b.at - a.at
const won = ({ games, reviews, played }: Yours) => games.flatMap((g) => (g.result === 'win' ? (gameThing(g, reviews[g.key], played) ?? []) : []))

/** Everything of yours that could be shared and hasn't been, the latest first. */
export function thingsFrom(yours: Yours, shared: Record<string, number>): Thing[] {
  const games = won(yours).filter((t) => t.kind === 'cassie' || t.review?.accuracy[t.game!.color] != null)
  return [...yours.milestones.map(mileThing), ...yours.moves.map((m, i) => legendaryThing(m, !i)), ...games]
    .filter((t) => !(t.key in shared))
    .sort(newest)
    .slice(0, THINGS)
    .flatMap((t) => {
      if (t.fen || !t.game) return [t]
      // Positions are read off the game only for the ones listed.
      const final = finalPosition(t.game)
      return final ? [{ ...t, fen: final.fen, lastMove: final.lastMove }] : []
    })
}

/** Home's two, the newer first: your latest Brilliant move, and the latest milestone or first win over one of Cassie's
 * levels, since a time. Once one is shared, the one before it takes its place; with none of a kind left, the other has both. */
export function momentsFrom(yours: Yours, shared: Record<string, number>, since = 0): Thing[] {
  const free = (list: Thing[]) => list.filter((t) => t.at > since && !(t.key in shared)).sort(newest)
  // Your first win at each level: the last of them, as games come newest first.
  const firsts = new Map(won(yours).flatMap((t): [number, Thing][] => (t.kind === 'cassie' ? [[t.level!, t]] : [])))
  const legendary = free(yours.moves.map((m, i) => legendaryThing(m, !i)))
  const others = free([...yours.milestones.map(mileThing), ...firsts.values()])
  return [...legendary.slice(0, others.length ? 1 : 2), ...others.slice(0, legendary.length ? 1 : 2)].sort(newest)
}

// Your place this week, from last time: the leaderboard takes a moment to come.
const PLACE_KEY = 'rookahead.place.v1'
function lastPlace(who: string | null): Place | null {
  try {
    const k = JSON.parse(localStorage.getItem(PLACE_KEY) ?? 'null') as (Place & { who: string }) | null
    return k?.who === who && k?.week === mondayOf(Date.now()) && k.xp ? k : null
  } catch {
    return null
  }
}

/** What you could share, Home's two of it, and your milestones (null while your wins are asked for); null until it's known. */
export function useThings(games: MyGame[], reviews: Record<string, CachedReview>, lichessUser: string, shared: Record<string, number> | null, active = true) {
  const { username, account } = useAccount()
  const who = account?.id ?? null
  const { moves, loading } = useLegendaryMoves(games, reviews)
  const { here: perfs, wins, counted } = useYourRatings(games, lichessUser, active)
  const visits = useStoreVersion('puzzles')
  const list = usePlayers(!!username)
  const place = useMemo(() => (list && username ? placeOf(list, username) : lastPlace(who)), [list, username, who])
  useEffect(() => {
    if (!list || !who) return
    try {
      localStorage.setItem(PLACE_KEY, JSON.stringify({ ...place, who }))
    } catch {
      // Storage full: known once the leaderboard has come.
    }
  }, [list, place, who])
  return useMemo(() => {
    if (!shared || loading) return null
    const days = Math.max(1, visitStreak(loadProgress(), localDayNumber(new Date())))
    const milestones = [...ratingMilestones(perfs), placeMilestone(place, (k) => hashed(k) in shared), streakMilestone(days, place ? levelAt(place.xp.total).level : undefined), legendaryMilestone(moves.map((m) => m.game.endedAt)), wins != null && who ? winsMilestone(wins, (n) => winsSince(who, n)) : null].filter((m) => m !== null)
    const yours: Yours = { games, reviews, moves, played: loadGames(), milestones }
    return { things: thingsFrom(yours, shared), moments: momentsFrom(yours, shared, Date.now() - 7 * 86400000), milestones: counted ? milestones : null }
  }, [games, reviews, moves, loading, shared, perfs, wins, counted, who, place, visits])
}

/** The game as the feed gets it: your Rookahead name in place of the one you played under, and no link to where it was played. */
export function forFeed(shared: SharedGame, game: MyGame, username: string, opponent: string): SharedGame {
  const [own, other] = game.color === 'white' ? (['White', 'Black'] as const) : (['Black', 'White'] as const)
  const headers = { ...shared.headers, [own]: username, [other]: opponent }
  delete headers.Link
  headers.Result = game.result === 'draw' ? '1/2-1/2' : (game.result === 'win') === (game.color === 'white') ? '1-0' : '0-1'
  // It says who won by name.
  const ended = howItEnded(game)
  delete headers.Termination
  if (ended && game.result !== 'draw') headers.Termination = `${game.result === 'win' ? username : opponent} won ${ended}`
  return { ...shared, headers, orientation: game.color }
}

/** A thing opened up to be shared. */
export interface Ready {
  thing: Thing
  /** The game as everyone will see it; none for a milestone or a rewind's card. */
  game: SharedGame | null
  facts: Facts
  /** The Brilliant moves in it that are yours. */
  legendary: number[]
}

/** Opens a thing up; null when its game can't be read. */
export async function readyThing(thing: Thing, all: MyGame[], username: string): Promise<Ready | null> {
  const { game, review } = thing
  if (!game) return { thing, game: null, facts: thing.facts ?? {}, legendary: [] }
  let shared = review ? await decodeSaved(review.token) : null
  if (!shared) {
    try {
      const { tree, headers } = treeFromPgn(game.pgn)
      shared = toSharedGame(mainline(tree), headers, game.color, null)
    } catch {
      return null
    }
  }
  const opponent = them(game)
  const facts: Facts = {}
  const accuracy = shared.review ? review?.accuracy[game.color] : null
  if (accuracy != null) facts.accuracy = Math.round(accuracy * 10) / 10
  const level = game.source === 'rookahead' ? playedOf(game, loadGames())?.level : undefined
  if (level) {
    facts.level = level
    facts.rating = levelInfo(level).rating
  } else {
    facts.rating = opponent.rating
    const speed = speedOf(game.time, game.source)
    const [from, to] = [ratingBefore(game, all), ratingAfter(game)]
    if (from != null && to != null && to !== from) facts.change = to - from
    if (speed !== 'untimed') {
      facts.speed = SPEED_LABEL[speed]
      facts.time = game.time.slice(0, 12)
    }
  }
  return { thing, game: forFeed(shared, game, username, level ? 'Cassie' : opponent.name), facts, legendary: legendaryMoves(shared, game.color).map((m) => m.ply) }
}

/** Its opening's name, on its own: the names are a file to fetch, and the game doesn't wait for them. */
export async function openingName({ startFen, moves }: SharedGame): Promise<string | undefined> {
  const line = mainline(addLine(createTree(startFen), ROOT_ID, moves).tree)
  return openingOf(await loadOpeningBook(), line)?.name.slice(0, 60)
}

/** The longest clip around a move, with a little of what came after it. */
export function clipAround(ply: number, last: number): [number, number] {
  const from = Math.max(0, Math.min(last, ply + 3) - CLIP_MAX)
  return [from, Math.min(last, from + CLIP_MAX)]
}

/** The part it opens on: a clip around its Brilliant move, the game's biggest, or how it ended. */
export function firstPart({ thing, game }: Ready): Part {
  if (!game) return { ply: null, clip: null }
  const last = game.moves.length
  return { ply: null, clip: clipAround(thing.ply ?? bigMove(game) ?? last, last) }
}

/** The same clip, somewhere else in the game. */
export function clipAt([from, to]: [number, number], start: number, last: number): [number, number] {
  const at = Math.max(0, Math.min(last - (to - from), start))
  return [at, at + to - from]
}

/** A clip's two ends, however one of them was moved: never empty, and never too long. */
export function clipTo([from, to]: [number, number], end: 0 | 1, at: number, last: number): [number, number] {
  if (end === 0) {
    const start = Math.min(at, last - 1)
    return [start, Math.min(Math.max(to, start + 1), start + CLIP_MAX)]
  }
  const stop = Math.max(at, 1)
  return [Math.max(Math.min(from, stop - 1), stop - CLIP_MAX), stop]
}

/** What it is with that part shown: a Brilliant move of yours alone is a post of its own kind. */
export function kindOf({ thing, game, facts, legendary }: Ready, { ply }: Part): PostKind {
  if (!game) return thing.kind
  return ply && legendary.includes(ply) ? 'legendary' : facts.level ? 'cassie' : 'game'
}

/** It was opened for a Brilliant move, and the clip shows it. */
const showsIt = ({ thing }: Ready, { clip }: Part) => !!thing.ply && !!clip && thing.ply > clip[0] && thing.ply <= clip[1]
export const suggestedTitle = (r: Ready, part: Part) => headline(showsIt(r, part) ? 'legendary' : kindOf(r, part), r.game, r.facts, part.ply ?? r.thing.ply)

/** What goes up for it. A Brilliant post names nobody, so its game doesn't either. */
export async function sharing(r: Ready, part: Part, title: string, say: string): Promise<Sharing> {
  const kind = kindOf(r, part)
  // The feed names it by its kind; a clip of a Brilliant move takes the name along.
  const words = { title: title.trim() || (showsIt(r, part) ? suggestedTitle(r, part) : ''), say: say.trim() }
  const { game, facts, thing } = r
  if (!game) return { kind, key: thing.key, token: null, ...part, ...words, facts: thing.card ? packCard(thing.card) : facts }
  const move = kind === 'legendary' ? part.ply : showsIt(r, part) ? thing.ply : null
  const headers = { ...game.headers }
  if (kind === 'legendary') {
    headers[game.orientation === 'white' ? 'Black' : 'White'] = 'Opponent'
    if (thing.game!.result !== 'win') delete headers.Termination
  }
  return { kind, key: hashed(move ? `${thing.game!.key}#${move}` : thing.game!.key), token: await encodeShare({ ...game, headers }), ...part, ...words, facts }
}
