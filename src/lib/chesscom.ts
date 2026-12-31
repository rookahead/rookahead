// Chess.com's public API (https://www.chess.com/news/view/published-data-api).
// No auth needed and it sends CORS headers, so the browser can call it directly.

export interface ChesscomPlayer {
  username: string
  rating: number
  result: string
}

export interface ChesscomGame {
  url: string
  pgn: string
  /** The link Chess.com's own PGN had, when it wasn't `url`: reviews may be saved under it (myGames.ts). */
  link?: string
  timeClass: string
  timeControl: string
  endTime: number
  rated: boolean
  white: ChesscomPlayer
  black: ChesscomPlayer
  opening?: string
}

interface ApiGame {
  url: string
  pgn?: string
  time_class: string
  time_control: string
  end_time: number
  rated: boolean
  rules: string
  white: { username: string; rating: number; result: string }
  black: { username: string; rating: number; result: string }
  eco?: string
}

const API = 'https://api.chess.com/pub'

/** Chess.com's 404: no such player, or (for a month's games) no games that month. */
class NotFound extends Error {}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal })
  if (res.status === 404) throw new NotFound('No Chess.com player with that username.')
  if (!res.ok) throw new Error(`Chess.com returned ${res.status}. Try again in a moment.`)
  return res.json() as Promise<T>
}

/** "https://www.chess.com/openings/Italian-Game-Two-Knights-Defense" → "Italian Game Two Knights Defense" */
/** True only for chess.com itself (or a subdomain), not URLs that merely mention it. */
export function isChesscomUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname
    return host === 'chess.com' || host.endsWith('.chess.com')
  } catch {
    return false
  }
}

export function openingFromEcoUrl(url?: string): string | undefined {
  const slug = url?.split('/openings/')[1]
  if (!slug) return undefined
  // Slugs often continue with the moves played: "...-Variation...9.Nc3-Bg7" or "...-Defense-2.Nf3".
  const name = decodeURIComponent(slug).split(/\.{3}\d|-\d/)[0]
  return name.replace(/-/g, ' ').trim() || undefined
}

const LINK_TAG = /^\[Link "([^"]*)"\]/m

/** The link in a PGN's tags. */
export const linkInPgn = (pgn: string): string | undefined => LINK_TAG.exec(pgn)?.[1]

/**
 * One game as the list keeps it, or null for a variant or a game with no moves. Since December 2026 the PGN links to
 * the game by another id than the list does (/live/0c495c21-f773-… for /live/189581891490). Reviews are saved under
 * the PGN's link and looked up by the list's, so the PGN gets the list's.
 */
function toGame(g: ApiGame): ChesscomGame | null {
  if (g.rules !== 'chess' || !g.pgn) return null
  const link = linkInPgn(g.pgn)
  const other = link !== undefined && link !== g.url
  return {
    url: g.url,
    pgn: other ? g.pgn.replace(LINK_TAG, () => `[Link "${g.url}"]`) : g.pgn,
    link: other ? link : undefined,
    timeClass: g.time_class,
    timeControl: g.time_control,
    endTime: g.end_time,
    rated: g.rated,
    white: g.white,
    black: g.black,
    opening: openingFromEcoUrl(g.eco),
  }
}

/** A player's photo, or null when they have none. */
export async function playerPhoto(username: string): Promise<string | null> {
  const { avatar } = await getJson<{ avatar?: string }>(`${API}/player/${encodeURIComponent(username.toLowerCase())}`)
  return avatar ?? null
}

/** A month's games, newest first. */
async function monthGames(url: string, signal?: AbortSignal): Promise<ChesscomGame[]> {
  const { games } = await getJson<{ games: ApiGame[] }>(url, signal)
  return games.reverse().flatMap((g) => toGame(g) ?? [])
}

/** Most recent standard-chess games, newest first. Reads back month by month until it has `min` games. */
export async function fetchRecentGames(username: string, min = 30, maxMonths = 3): Promise<ChesscomGame[]> {
  const user = username.trim().toLowerCase()
  if (!user) return []
  const { archives } = await getJson<{ archives: string[] }>(`${API}/player/${encodeURIComponent(user)}/games/archives`)
  const games: ChesscomGame[] = []
  for (const archive of archives.slice(-maxMonths).reverse()) {
    games.push(...(await monthGames(archive)))
    if (games.length >= min) break
  }
  return games
}

/**
 * The games of every month from `since`'s (ms) to now's, newest first: what's new since the last fetch, in one
 * request most of the time, without asking for the list of months first. A month with no games is skipped.
 */
export async function fetchGamesSince(username: string, since: number, now = Date.now()): Promise<ChesscomGame[]> {
  const user = username.trim().toLowerCase()
  if (!user) return []
  // Chess.com files games under the month (UTC) they ended in.
  const month = (ms: number) => new Date(ms).getUTCFullYear() * 12 + new Date(ms).getUTCMonth()
  const games: ChesscomGame[] = []
  for (let m = month(now); m >= Math.max(month(since), month(now) - 2); m--) {
    const url = `${API}/player/${encodeURIComponent(user)}/games/${Math.floor(m / 12)}/${String((m % 12) + 1).padStart(2, '0')}`
    try {
      games.push(...(await monthGames(url)))
    } catch (err) {
      // A month with no games yet answers 404.
      if (!(err instanceof NotFound)) throw err
    }
  }
  return games
}

/** A whole year's games, a month at a time (Chess.com turns down several requests at once), given to `onGames` as they come. */
export async function fetchYear(username: string, year: number, onGames: (games: ChesscomGame[]) => void, signal?: AbortSignal): Promise<void> {
  const player = `${API}/player/${encodeURIComponent(username.trim().toLowerCase())}/games`
  const { archives } = await getJson<{ archives: string[] }>(`${player}/archives`, signal)
  for (const url of archives.filter((a) => a.includes(`/games/${year}/`))) onGames(await monthGames(url, signal))
}

export const DRAW_RESULTS = new Set(['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'])

/** The game's outcome from `username`'s side. */
export function outcomeFor(game: ChesscomGame, username: string): 'win' | 'loss' | 'draw' {
  const me = game.white.username.toLowerCase() === username.toLowerCase() ? game.white : game.black
  if (me.result === 'win') return 'win'
  return DRAW_RESULTS.has(me.result) ? 'draw' : 'loss'
}

/** "600" → "10 min", "180+2" → "3 | 2", "1/86400" → "1 day". */
export function formatTimeControl(tc: string): string {
  if (tc.includes('/')) {
    const days = Math.round(Number(tc.split('/')[1]) / 86400)
    return `${days} day${days === 1 ? '' : 's'}`
  }
  const [base, inc] = tc.split('+').map(Number)
  const minutes = base / 60
  const label = minutes >= 1 ? `${+minutes.toFixed(1)}` : `${base}s`
  if (inc) return `${label} | ${inc}`
  return minutes >= 1 ? `${label} min` : label
}
