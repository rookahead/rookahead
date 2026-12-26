import type { Color } from './evaluation'
import { number, obj, oneOf, text } from './readSafe'
import { clipOf, KIND_PIECE, type Clip, type Ending, type KindName, type Year } from './year'
import { voiceOf } from './yearWords'

// A card of "Your 2026 rewind" on the feed: only what that one card shows, and never the name they play under. It goes up
// as the post's facts, which the database keeps to 400 characters, and is drawn again from them.

export type CardId = 'games' | 'rating' | 'opening' | 'hour' | 'best' | 'worst' | 'you'
export const CARD_COLOR: Record<CardId, string> = { games: '#0d2a85', rating: '#2458d3', opening: '#a5b9e8', hour: '#14152b', best: '#0f5a43', worst: '#b9281f', you: '#5b2fd0' }
const CARDS = Object.keys(CARD_COLOR) as CardId[]

/** One card, and as much of the year as it needs. */
export interface Card {
  id: CardId
  year: Year
}

const clipFacts = ({ fen, line, mated }: Clip) => ({ ...(fen && { fen }), line, ...(mated && { mated: true }) })
const story = ({ speed, from, to, best }: NonNullable<Year['rating']>) => ({ speed, from, to, best })

/** A card as it's sent. */
export function packCard({ id, year: y }: Card): Record<string, unknown> {
  const { rating: r, opening: o, hour: h, best: b, worst: w } = y
  const own: Record<CardId, () => object> = {
    games: () => ({ games: y.games, months: y.months, played: y.played }),
    rating: () => ({ ...story(r!), points: r!.line }),
    opening: () => ({ name: o!.name, games: o!.games, color: o!.color, ...clipFacts(o!.clip) }),
    hour: () => ({ best: h!.best, win: h!.win, late: h!.late, rates: h!.rates.map((n) => n && Math.round(n * 100) / 100) }),
    best: () => ({ theirs: b!.theirs, above: b!.above, ending: b!.ending, noQueen: b!.noQueen, color: b!.color, ...clipFacts(b!.clip) }),
    // Whoever beat them is named only where the card does.
    worst: () => ({ ending: w!.ending, moves: w!.length, ...(w!.favourite ? { favourite: true } : { opponent: w!.opponent }), color: w!.color, ...clipFacts(w!.clip) }),
    you: () => ({ kind: y.kind.name, games: y.games, won: y.won, days: y.days, streak: y.streak, mates: y.mates, rating: r && story(r), theirs: b?.theirs, hour: h?.best }),
  }
  return { card: id, voice: voiceOf(y.name), ...own[id]() }
}

const ENDINGS: readonly Ending[] = ['mate', 'resign', 'time', 'left', 'other']
const KINDS = Object.keys(KIND_PIECE) as KindName[]
const COLORS: readonly Color[] = ['white', 'black']
/** The most moves on a card's board: a loss's nine. */
const MOVES = 9
const whole = (v: unknown, min = 0, max = 1e6) => (Number.isInteger(v) ? number(v, min, max) : undefined)

function readStory(raw: unknown): Omit<NonNullable<Year['rating']>, 'line'> | undefined {
  const f = obj(raw)
  const [speed, from, to, best] = [text(f.speed, 14), whole(f.from, 1, 5000), whole(f.to, 1, 5000), whole(f.best, 1, 5000)]
  return speed && from && to && best ? { speed, from, to, best } : undefined
}

function readClip(f: Record<string, unknown>): Clip | null {
  const line = text(f.line, 100)
  if (!line || line.split(' ').length > MOVES) return null
  return clipOf(line, Infinity, text(f.fen, 100))
}

/** A card as it came; null when it isn't one that can be drawn. */
export function readCard(raw: unknown): Card | null {
  const f = obj(raw)
  const id = oneOf(f.card, CARDS)
  if (!id) return null
  const year: Year = { site: 'chesscom', name: '', voice: whole(f.voice, 0, 5) ?? 0, games: whole(f.games) ?? 0, won: 0, drawn: 0, months: [], played: 0, days: 0, streak: 0, mates: 0, kind: { name: 'The Brave Pawn', piece: 'pawn' } }
  const card = (part: Partial<Year> | false | 0 | '' | null | undefined): Card | null => (part ? { id, year: { ...year, ...part } } : null)
  const color = oneOf(f.color, COLORS)
  const ending = oneOf(f.ending, ENDINGS)
  if (id === 'games') {
    const months = Array.isArray(f.months) ? f.months.map((n) => whole(n) ?? 0) : []
    return card(year.games > 0 && months.length === 12 && { months, played: number(f.played, 0, 4e10) ?? 0 })
  }
  if (id === 'rating') {
    const said = readStory(f)
    const line = Array.isArray(f.points) ? f.points.flatMap((n) => whole(n, 1, 5000) ?? []) : []
    return card(said && line.length > 1 && line.length <= 14 && line.includes(said.best) && { rating: { ...said, line } })
  }
  if (id === 'opening') {
    const [name, clip] = [text(f.name, 60), readClip(f)]
    return card(name && color && clip && year.games > 0 && { opening: { name, games: year.games, share: 0, color, clip } })
  }
  if (id === 'hour') {
    const [best, win] = [whole(f.best, 0, 23), number(f.win, 0, 1)]
    const rates = Array.isArray(f.rates) ? f.rates.map((n) => number(n, 0, 1) ?? null) : []
    return card(best !== undefined && win !== undefined && rates.length === 24 && rates[best] !== null && { hour: { best, win, rates, late: number(f.late, 0, 1) ?? null } })
  }
  if (id === 'you') {
    const kind = oneOf(f.kind, KINDS)
    const [theirs, hour, rating] = [whole(f.theirs, 1, 5000), whole(f.hour, 0, 23), readStory(f.rating)]
    return card(
      kind && year.games > 0 && {
        kind: { name: kind, piece: KIND_PIECE[kind] },
        won: whole(f.won) ?? 0,
        days: whole(f.days) ?? 0,
        streak: whole(f.streak) ?? 0,
        mates: whole(f.mates) ?? 0,
        rating: rating && { ...rating, line: [] },
        best: theirs ? { ...NOBODY, theirs } : undefined,
        hour: hour === undefined ? undefined : { best: hour, win: 0, rates: [], late: null },
      },
    )
  }
  const clip = readClip(f)
  if (!clip || !color || !ending) return null
  const moment = { ...NOBODY, color, ending, clip }
  if (id === 'best') {
    const theirs = whole(f.theirs, 1, 5000)
    return card(theirs && { best: { ...moment, theirs, above: whole(f.above, -5000, 5000), noQueen: f.noQueen === true } })
  }
  const [length, opponent] = [whole(f.moves, 1, 999), text(f.opponent, 40)]
  const favourite = f.favourite === true
  return card(length && (favourite || opponent) && { worst: { ...moment, length, favourite, opponent: opponent ?? '' } })
}

/** What a card leaves out of a game. */
const NOBODY: NonNullable<Year['best']> = { url: '', color: 'white', opponent: '', ending: 'other', length: 0, noQueen: false, clip: { pieces: [], moves: [], mated: null, line: '' } }
