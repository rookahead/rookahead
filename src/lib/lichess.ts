// Lichess's public API (https://lichess.org/api#tag/Games/operation/apiGamesUser).
// No auth needed and it sends CORS headers, so the browser can call it directly.
import type { Color } from './evaluation'

export interface LichessPlayer {
  username: string
  /** Missing for Lichess's AI and unrated pairings without one. */
  rating?: number
}

export interface LichessGame {
  url: string
  pgn: string
  /** "300+3" like Chess.com's; "1/86400" per day for correspondence; "-" when unlimited. */
  timeControl: string
  /** Seconds, like Chess.com's `end_time`. */
  endTime: number
  rated: boolean
  white: LichessPlayer
  black: LichessPlayer
  /** Absent for a draw. */
  winner?: Color
  opening?: string
}

interface ApiPlayer {
  user?: { name: string; id: string }
  aiLevel?: number
  rating?: number
  ratingDiff?: number
}

export interface ApiGame {
  id: string
  rated: boolean
  variant: string
  status: string
  createdAt?: number
  lastMoveAt: number
  speed?: string
  /** The moves, with spaces between. */
  moves?: string
  players: { white: ApiPlayer; black: ApiPlayer }
  winner?: Color
  opening?: { eco: string; name: string }
  clock?: { initial: number; increment: number }
  daysPerTurn?: number
  pgn?: string
}

const API = 'https://lichess.org/api'
/** Standard chess only: variants and games from a set-up position are left out. */
const PERF_TYPES = 'ultraBullet,bullet,blitz,rapid,classical,correspondence'
/** Games that never really started. */
const UNPLAYED = new Set(['created', 'started', 'aborted', 'noStart'])

/**
 * A Lichess game link written one way, "https://lichess.org/PndlSDZg", as the games list writes it: a game's PGN
 * may say "https://lichess.org/game/PndlSDZg" (newer games) or add a side or a player's longer id. Anything else
 * is returned as it is.
 */
export function lichessGameUrl(url: string): string {
  const m = /^https:\/\/lichess\.org\/(?:game\/)?([A-Za-z0-9]{8})(?:[A-Za-z0-9]{4})?(?:\/(?:white|black))?\/?$/.exec(url)
  return m ? `https://lichess.org/${m[1]}` : url
}

/** True only for lichess.org itself (or a subdomain), not URLs that merely mention it. */
export function isLichessUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname
    return host === 'lichess.org' || host.endsWith('.lichess.org')
  } catch {
    return false
  }
}

function player(p: ApiPlayer): LichessPlayer {
  if (p.user) return { username: p.user.name, rating: p.rating }
  return { username: p.aiLevel ? `Lichess AI level ${p.aiLevel}` : 'Anonymous' }
}

function timeControl(g: ApiGame): string {
  if (g.clock) return `${g.clock.initial}+${g.clock.increment}`
  if (g.daysPerTurn) return `1/${g.daysPerTurn * 86400}`
  return '-'
}

/** One line of the API's ndjson, or null for a game we can't review. */
export function parseGame(g: ApiGame): LichessGame | null {
  if (g.variant !== 'standard' || UNPLAYED.has(g.status) || !g.pgn) return null
  return {
    url: `https://lichess.org/${g.id}`,
    pgn: g.pgn,
    timeControl: timeControl(g),
    endTime: Math.floor(g.lastMoveAt / 1000),
    rated: g.rated,
    white: player(g.players.white),
    black: player(g.players.black),
    winner: g.winner,
    opening: g.opening?.name,
  }
}

/** Most recent standard-chess games, newest first. With your token, for your own games, Lichess sends them three
 * times faster; a token it no longer takes is dropped and the games asked for without it. `perfType`: one speed's. */
export async function fetchRecentGames(username: string, max = 30, token?: string, perfType = PERF_TYPES, signal?: AbortSignal): Promise<LichessGame[]> {
  const user = username.trim().toLowerCase()
  if (!user) return []
  const params = new URLSearchParams({ max: String(max), pgnInJson: 'true', opening: 'true', clocks: 'true', perfType })
  const url = `${API}/games/user/${encodeURIComponent(user)}?${params}`
  let res = await fetch(url, { signal, headers: { Accept: 'application/x-ndjson', ...(token && { Authorization: `Bearer ${token}` }) } })
  if (token && res.status === 401) res = await fetch(url, { signal, headers: { Accept: 'application/x-ndjson' } })
  if (res.status === 404) throw new Error('No Lichess player with that username.')
  if (res.status === 429) throw new Error('Lichess is busy. Try again in a minute.')
  if (!res.ok) throw new Error(`Lichess returned ${res.status}. Try again in a moment.`)
  const games: LichessGame[] = []
  for (const line of (await res.text()).split('\n')) {
    if (!line.trim()) continue
    const game = parseGame(JSON.parse(line) as ApiGame)
    if (game) games.push(game)
  }
  return games
}

/**
 * A whole year's games, given to `onGames` as they come. Lichess sends about 20 a second, or three times that with your
 * token for your own.
 */
export async function fetchYear(username: string, year: number, onGames: (games: ApiGame[]) => void, token?: string, signal?: AbortSignal): Promise<void> {
  const params = new URLSearchParams({ since: String(Date.UTC(year, 0, 1)), until: String(Date.UTC(year + 1, 0, 1) - 1), opening: 'true', perfType: PERF_TYPES })
  const url = `${API}/games/user/${encodeURIComponent(username.trim().toLowerCase())}?${params}`
  let res = await fetch(url, { signal, headers: { Accept: 'application/x-ndjson', ...(token && { Authorization: `Bearer ${token}` }) } })
  if (token && res.status === 401) res = await fetch(url, { signal, headers: { Accept: 'application/x-ndjson' } })
  if (res.status === 404) throw new Error('No Lichess player with that username.')
  if (res.status === 429) throw new Error('Lichess is busy. Try again in a minute.')
  if (!res.ok || !res.body) throw new Error(`Lichess returned ${res.status}. Try again in a moment.`)
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let rest = ''
  for (;;) {
    const { done, value } = await reader.read()
    rest += done ? '\n' : decoder.decode(value, { stream: true })
    const lines = rest.split('\n')
    rest = lines.pop()!
    const games = lines.filter((l) => l.trim()).map((l) => JSON.parse(l) as ApiGame)
    if (games.length) onGames(games.filter((g) => g.variant === 'standard' && !UNPLAYED.has(g.status)))
    if (done) return
  }
}

/** The game's outcome from `username`'s side. */
export function outcomeFor(game: LichessGame, username: string): 'win' | 'loss' | 'draw' {
  if (!game.winner) return 'draw'
  const meWhite = game.white.username.toLowerCase() === username.trim().toLowerCase()
  return (game.winner === 'white') === meWhite ? 'win' : 'loss'
}
