// "Your 2026 rewind" (pages/Year.tsx): what a year of games comes to, worked out from the games alone, without an engine.
import { Chess, type Square } from 'chess.js'
import { DRAW_RESULTS, type ChesscomGame } from './chesscom'
import type { Color } from './evaluation'
import type { ApiGame } from './lichess'
import type { StickerPiece } from './stickerShapes'

export const YEAR = 2026
export type YearSite = 'chesscom' | 'lichess'

/** How a game ended: on the board, by resigning, on time, by leaving, or any other way (draws). */
export type Ending = 'mate' | 'resign' | 'time' | 'left' | 'other'

/** One game from the player's side, from either site. Times are in ms. */
export interface YearGame {
  url: string
  start: number
  end: number
  speed: string
  /** Days per move: not played at any one hour. */
  slow: boolean
  rated: boolean
  color: Color
  result: 'win' | 'loss' | 'draw'
  ending: Ending
  /** Yours before the game and after it. Chess.com only says the second. */
  before?: number
  after?: number
  theirs?: number
  opponent: string
  opening?: string
  /** The moves, with spaces between. */
  moves: string
}

const same = (a: string, b: string) => a.toLowerCase() === b.trim().toLowerCase()

/** A PGN's moves alone: no tags, clocks, numbers, side lines' marks or result. */
export const movesOf = (pgn: string): string =>
  pgn
    .replace(/^\[.*\]\s*$/gm, '')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\d+\.+|\$\d+|1-0|0-1|1\/2-1\/2|\*/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')

const ENDINGS: Record<string, Ending> = { checkmated: 'mate', resigned: 'resign', timeout: 'time', abandoned: 'left' }

export function fromChesscomGame(g: ChesscomGame, user: string): YearGame {
  const color: Color = same(g.white.username, user) ? 'white' : 'black'
  const me = g[color]
  const them = color === 'white' ? g.black : g.white
  const result = me.result === 'win' ? 'win' : DRAW_RESULTS.has(me.result) ? 'draw' : 'loss'
  const day = /^\[UTCDate "([\d.]+)"\]/m.exec(g.pgn)?.[1]
  const time = /^\[UTCTime "([\d:]+)"\]/m.exec(g.pgn)?.[1]
  const start = day && time ? Date.parse(`${day.replace(/\./g, '-')}T${time}Z`) : NaN
  const end = g.endTime * 1000
  return {
    url: g.url,
    start: start <= end ? start : end,
    end,
    speed: g.timeClass,
    slow: g.timeClass === 'daily',
    rated: g.rated,
    color,
    result,
    ending: ENDINGS[result === 'win' ? them.result : me.result] ?? 'other',
    after: me.rating,
    theirs: them.rating,
    opponent: them.username,
    opening: g.opening,
    moves: movesOf(g.pgn),
  }
}

const STATUSES: Record<string, Ending> = { mate: 'mate', resign: 'resign', outoftime: 'time', timeout: 'left' }

export function fromLichessGame(g: ApiGame, user: string): YearGame {
  const color: Color = g.players.white.user && same(g.players.white.user.name, user) ? 'white' : 'black'
  const me = g.players[color]
  const them = g.players[color === 'white' ? 'black' : 'white']
  return {
    url: `https://lichess.org/${g.id}`,
    start: g.createdAt ?? g.lastMoveAt,
    end: g.lastMoveAt,
    speed: g.speed === 'ultraBullet' ? 'bullet' : (g.speed ?? 'rapid'),
    slow: g.speed === 'correspondence',
    rated: g.rated,
    color,
    result: !g.winner ? 'draw' : g.winner === color ? 'win' : 'loss',
    ending: STATUSES[g.status] ?? 'other',
    before: me.rating,
    after: me.rating === undefined ? undefined : me.rating + (me.ratingDiff ?? 0),
    theirs: them.rating,
    opponent: them.user?.name ?? (them.aiLevel ? 'the computer' : 'someone'),
    opening: g.opening?.name,
    moves: g.moves ?? '',
  }
}

// ── Openings ──

const NAMES: [RegExp, string][] = [
  [/^(King|Queen|Bishop|Bird|Owen|Alekhine|Petrov|Larsen|Philidor)s /, "$1's "],
  [/^Caro Kann/, 'Caro-Kann'],
  [/^(Nimzo|Bogo|Old) Indian/, '$1-Indian'],
  [/^Old-Indian/, 'Old Indian'],
  [/^Giuoco Piano.*/, 'Italian Game'],
  [/^Ruy Lopez.*/, 'Ruy Lopez'],
  [/^Closed Sicilian.*/, 'Sicilian Defense'],
  [/^(Queen's Gambit) (Accepted|Declined).*/, '$1 $2'],
]

/** An opening's own name, without its variation: "Italian Game: Two Knights Defense" and Chess.com's "Italian Game Two Knights Defense" are both the Italian Game. */
export function openingFamily(name: string): string {
  let family = name.split(/[:,]/)[0].trim()
  for (const [from, to] of NAMES) family = family.replace(from, to)
  if (/^(Queen's Gambit (Accepted|Declined)|Ruy Lopez)$/.test(family)) return family
  if (/London System/.test(name)) return 'London System'
  return /^.*?\b(Defense|Opening|Game|Gambit|System|Attack|Countergambit)\b/.exec(family)?.[0] ?? family
}

/** Where a game was called nothing more than its first move. */
const VAGUE = /^(King's Pawn|Queen's Pawn)|^Undefined/

// ── A position that plays ──

/** A few moves on a board: each piece keeps its id, and `at` is its square after each one (null once it's taken). */
export interface Clip {
  pieces: { id: string; at: (string | null)[]; as: string[] }[]
  /** From and to, for each. */
  moves: [string, string][]
  /** The mated king's square, at the end. */
  mated: string | null
  /** The moves as they're written, and the position before them when it isn't the start: enough to make it again. */
  line: string
  fen?: string
}

/** The last `most` of a game's moves (all of an opening's), or null when they can't be played. `start`: from a position. */
export function clipOf(moves: string, most = Infinity, start?: string): Clip | null {
  try {
    const game = new Chess(start)
    const sans = moves.split(' ')
    const from = Math.max(0, sans.length - most)
    for (const san of sans.slice(0, from)) game.move(san)
    const fen = from || start ? game.fen() : undefined
    const on = new Map<string, Clip['pieces'][number]>()
    for (const p of game.board().flat()) if (p) on.set(p.square, { id: p.square, at: [p.square], as: [p.color === 'w' ? p.type.toUpperCase() : p.type] })
    const pieces = [...on.values()]
    const played: [string, string][] = []
    for (const san of sans.slice(from)) {
      const m = game.move(san)
      const taken = m.captured && on.get(m.isEnPassant() ? `${m.to[0]}${m.from[1]}` : m.to)
      if (taken) on.delete(taken.at.at(-1)!)
      const go = (a: string, b: string) => {
        const p = on.get(a)!
        on.delete(a)
        on.set(b, p)
      }
      go(m.from, m.to)
      if (m.isKingsideCastle()) go(`h${m.from[1]}`, `f${m.from[1]}`)
      if (m.isQueensideCastle()) go(`a${m.from[1]}`, `d${m.from[1]}`)
      const now = new Map([...on].map(([square, p]) => [p, square]))
      for (const p of pieces) {
        p.at.push(now.get(p) ?? null)
        p.as.push(p === on.get(m.to) && m.promotion ? (m.color === 'w' ? m.promotion.toUpperCase() : m.promotion) : p.as.at(-1)!)
      }
      played.push([m.from, m.to])
    }
    const mated = game.isCheckmate() ? (game.findPiece({ type: 'k', color: game.turn() })[0] as Square) : null
    return { pieces, moves: played, mated, line: sans.slice(from).join(' '), fen }
  } catch {
    return null
  }
}

// ── The year ──

export interface Moment {
  url: string
  color: Color
  opponent: string
  theirs?: number
  /** Theirs over yours. */
  above?: number
  ending: Ending
  /** Whole moves, counted as people do. */
  length: number
  /** Won it without a queen, against one. */
  noQueen: boolean
  clip: Clip
}

export interface Year {
  site: YearSite
  name: string
  /** Which of Cassie's lines are theirs, where the name isn't known: a card on the feed (yearPost.ts). */
  voice?: number
  games: number
  won: number
  drawn: number
  /** Games in each month, from January. */
  months: number[]
  /** Time at the board, in ms; daily games aside. */
  played: number
  rating?: { speed: string; from: number; to: number; best: number; line: number[] }
  opening?: { name: string; games: number; share: number; color: Color; clip: Clip }
  /** `rates` runs from midnight, null where there were too few games to say; late is midnight to five. */
  hour?: { best: number; win: number; rates: (number | null)[]; late: number | null }
  best?: Moment
  worst?: Moment & { favourite: boolean }
  /** Days in a row with a game, wins in a row, and checkmates given. */
  days: number
  streak: number
  mates: number
  kind: YearKind
}

export interface YearKind {
  name: string
  piece: StickerPiece
}

const DAY = 86_400_000
/** A board left open overnight isn't a game that long. */
const LONGEST = 3 * 3_600_000
/** A rating line and a best hour need this many games to mean anything. */
const RATED_MIN = 10
const HOUR_MIN = 40

const count = <T>(list: T[]) => {
  const n = new Map<T, number>()
  for (const x of list) n.set(x, (n.get(x) ?? 0) + 1)
  return n
}
const top = <T>(n: Map<T, number>) => [...n].reduce<[T, number] | null>((a, b) => (a && a[1] >= b[1] ? a : b), null)
const plies = (g: YearGame) => (g.moves ? g.moves.split(' ').length : 0)

function ratingOf(games: YearGame[]): Year['rating'] {
  const rated = games.filter((g) => g.rated && g.after !== undefined)
  const [speed, n] = top(count(rated.map((g) => g.speed))) ?? ['', 0]
  if (n < RATED_MIN) return undefined
  const all = rated.filter((g) => g.speed === speed)
  const line = [all[0].before ?? all[0].after!, ...all.map((g) => g.after!)]
  const best = Math.max(...line)
  // A dozen points, the best among them: every game would be a scribble.
  const at = new Set([line.indexOf(best), ...Array.from({ length: 12 }, (_, i) => Math.round((i / 11) * (line.length - 1)))])
  return { speed, from: line[0], to: line.at(-1)!, best, line: [...at].sort((a, b) => a - b).map((i) => line[i]) }
}

/** The moves played most from the start, as long as most of the games agree. */
function usualLine(games: YearGame[], most = 8): string {
  let left = games.map((g) => g.moves.split(' '))
  const line: string[] = []
  while (line.length < most) {
    const next = top(count(left.map((m) => m[line.length]).filter(Boolean)))
    if (!next || (line.length >= 3 && next[1] < games.length * 0.35)) break
    left = left.filter((m) => m[line.length] === next[0])
    line.push(next[0])
  }
  return line.join(' ')
}

function openingOf(games: YearGame[]): Year['opening'] {
  const named = games.flatMap((g) => (g.opening && g.moves ? [{ g, family: openingFamily(g.opening) }] : []))
  const families = count(named.map((x) => x.family))
  const known = top(new Map([...families].filter(([name]) => !VAGUE.test(name))))
  const best = known && known[1] >= 3 ? known : null
  if (!best) return undefined
  const mine = named.filter((x) => x.family === best[0]).map((x) => x.g)
  const color = top(count(mine.map((g) => g.color)))![0]
  const clip = clipOf(usualLine(mine.filter((g) => g.color === color)))
  return clip ? { name: best[0], games: best[1], share: best[1] / games.length, color, clip } : undefined
}

function hourOf(games: YearGame[]): Year['hour'] {
  const live = games.filter((g) => !g.slow)
  if (live.length < HOUR_MIN) return undefined
  const hours = Array.from({ length: 24 }, () => ({ n: 0, won: 0 }))
  for (const g of live) {
    const h = hours[new Date(g.start).getHours()]
    h.n++
    if (g.result === 'win') h.won++
  }
  const enough = Math.max(5, live.length * 0.015)
  const usual = live.filter((g) => g.result === 'win').length / live.length
  // Ten ordinary games are added to each hour, so a lucky five don't beat a good fifty.
  const score = hours.map((h) => (h.n >= enough ? (h.won + usual * 10) / (h.n + 10) : -1))
  if (score.filter((s) => s >= 0).length < 3) return undefined
  const best = score.indexOf(Math.max(...score))
  const night = hours.slice(0, 5).reduce((a, h) => ({ n: a.n + h.n, won: a.won + h.won }), { n: 0, won: 0 })
  return {
    best,
    win: hours[best].won / hours[best].n,
    rates: hours.map((h) => (h.n >= enough ? h.won / h.n : null)),
    late: night.n >= Math.max(10, enough) ? night.won / night.n : null,
  }
}

function moment(g: YearGame, most: number): Moment | null {
  const clip = clipOf(g.moves, most)
  if (!clip) return null
  const mine = g.color === 'white' ? 'Q' : 'q'
  const left = clip.pieces.filter((p) => p.at.at(-1)).map((p) => p.as.at(-1))
  const above = g.theirs !== undefined && (g.before ?? g.after) !== undefined ? g.theirs - (g.before ?? g.after)! : undefined
  return {
    url: g.url,
    color: g.color,
    opponent: g.opponent,
    theirs: g.theirs,
    above,
    ending: g.ending,
    length: Math.ceil(plies(g) / 2),
    noQueen: !left.includes(mine) && left.includes(mine === 'Q' ? 'q' : 'Q'),
    clip,
  }
}

/** The strongest player beaten. One who left, or ran out of time, only when there's no other. */
function bestOf(games: YearGame[]): Moment | undefined {
  const won = games.filter((g) => g.result === 'win' && g.theirs !== undefined && g.rated && plies(g) >= 10)
  const fair = won.filter((g) => g.ending === 'mate' || g.ending === 'resign')
  for (const g of (fair.length ? fair : won).sort((a, b) => b.theirs! - a.theirs!).slice(0, 3)) {
    const m = moment(g, 5)
    if (m) return m
  }
}

/** The quickest checkmate, or else the quickest time they gave up. */
function worstOf(games: YearGame[], favourite?: string): Year['worst'] {
  const lost = games.filter((g) => g.result === 'loss' && plies(g) >= 4).sort((a, b) => plies(a) - plies(b))
  const g = lost.find((x) => x.ending === 'mate' && plies(x) <= 50) ?? lost.find((x) => x.ending === 'resign' && plies(x) <= 60)
  const m = g && moment(g, 9)
  return m ? { ...m, favourite: Boolean(g.opening && openingFamily(g.opening) === favourite) } : undefined
}

/** The most days in a row with a game. */
function dayRun(games: YearGame[]): number {
  const days = [...new Set(games.map((g) => { const d = new Date(g.end); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY }))].sort((a, b) => a - b)
  let best = 0
  let run = 0
  days.forEach((d, i) => {
    run = i && d - days[i - 1] === 1 ? run + 1 : 1
    best = Math.max(best, run)
  })
  return best
}

function winRun(games: YearGame[]): number {
  let best = 0
  let run = 0
  for (const g of games) best = Math.max(best, (run = g.result === 'win' ? run + 1 : 0))
  return best
}

/** Each kind's piece. */
export const KIND_PIECE = {
  'The Late Knight': 'knight',
  'The Early Bishop': 'bishop',
  'The Promoted Pawn': 'queen',
  'The Giant Slayer': 'pawn',
  'The One-Trick Pony': 'knight',
  'The Speeding Bishop': 'bishop',
  'The Peaceful King': 'king',
  'The Tireless Rook': 'rook',
  'The Stubborn King': 'king',
  'The Hungry Queen': 'queen',
  'The Brave Pawn': 'pawn',
} satisfies Record<string, StickerPiece>
export type KindName = keyof typeof KIND_PIECE

/** What the year made of them: whichever of these they did the most of, next to how much of it is a lot. */
function kindOf(games: YearGame[], y: Omit<Year, 'kind'>): YearKind {
  const n = games.length
  const live = games.filter((g) => !g.slow)
  const share = (list: YearGame[], of = n) => (of ? list.length / of : 0)
  const between = (from: number, to: number) => share(live.filter((g) => { const h = new Date(g.start).getHours(); return h >= from && h < to }), live.length)
  const kinds: [number, KindName][] = [
    [(between(23, 24) + between(0, 5)) / 0.3, 'The Late Knight'],
    [between(5, 9) / 0.3, 'The Early Bishop'],
    [y.rating ? (y.rating.to - y.rating.from) / 250 : 0, 'The Promoted Pawn'],
    [(y.best?.above ?? 0) / 350, 'The Giant Slayer'],
    [(y.opening?.share ?? 0) / 0.5, 'The One-Trick Pony'],
    [share(games.filter((g) => g.speed === 'bullet')) / 0.65, 'The Speeding Bishop'],
    [share(games.filter((g) => g.result === 'draw')) / 0.14, 'The Peaceful King'],
    [n / 2000, 'The Tireless Rook'],
    [games.reduce((a, g) => a + plies(g), 0) / n / 2 / 46, 'The Stubborn King'],
    [y.won / n / 0.58, 'The Hungry Queen'],
  ]
  const most = kinds.reduce((a, b) => (b[0] > a[0] ? b : a))
  // A handful of games says little about anyone.
  const name = n >= 20 && most[0] >= 1 ? most[1] : 'The Brave Pawn'
  return { name, piece: KIND_PIECE[name] }
}

/** Everything the cards say, or null for a year without a game. */
export function yearOf(list: YearGame[], site: YearSite, name: string): Year | null {
  if (!list.length) return null
  const games = [...list].sort((a, b) => a.end - b.end)
  const months = Array<number>(12).fill(0)
  for (const g of games) {
    const d = new Date(g.end)
    // Both sites keep the year by London's clock: its first or last night may be next door here.
    months[d.getFullYear() < YEAR ? 0 : d.getFullYear() > YEAR ? 11 : d.getMonth()]++
  }
  const opening = openingOf(games)
  const year = {
    site,
    name,
    games: games.length,
    won: games.filter((g) => g.result === 'win').length,
    drawn: games.filter((g) => g.result === 'draw').length,
    months,
    played: games.reduce((a, g) => a + (g.slow ? 0 : Math.min(g.end - g.start, LONGEST)), 0),
    rating: ratingOf(games),
    opening,
    hour: hourOf(games),
    best: bestOf(games),
    worst: worstOf(games, opening?.name),
    days: dayRun(games),
    streak: winRun(games),
    mates: games.filter((g) => g.result === 'win' && g.ending === 'mate').length,
  }
  return { ...year, kind: kindOf(games, year) }
}
