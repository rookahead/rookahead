// Finished reviews, kept in the browser so the home page can show accuracy and reopen a game
// instantly. Each entry holds the review as a share-link token (~0.5 KB).
import type { Color } from './evaluation'
import { isChesscomUrl } from './chesscom'
import { isLichessUrl, lichessGameUrl } from './lichess'
import type { ReviewLines } from './regrade'
import { markChanged, STORE_KEYS } from './syncBus'
import type { MoveNode, PgnHeaders } from './tree'
import type { Score } from './uci'

export interface CachedReview {
  /** Share-link token: the game and its review. */
  token: string
  white: string
  black: string
  accuracy: Record<Color, number | null>
  /** How many Brilliant moves each side played, the Legendary ones included. */
  brilliant: Record<Color, number>
  /** Whether each side played two Brilliant moves in a row (a medal); missing on reviews saved before medals. */
  backToBack?: Record<Color, boolean>
  /** When it was saved (ms). */
  at: number
  /** The RULES_VERSION that graded it; missing on reviews saved before the rules had versions. */
  rules?: number
  /** The SEARCH_VERSION that searched it; missing on reviews saved before searches had versions. */
  search?: number
  /** What a new set of rules needs to grade it again without the engine (regrade.ts); missing on older reviews. */
  lines?: ReviewLines
}

const KEY = STORE_KEYS.reviews
export const REVIEWS_LIMIT = 300

const defaultStorage = (): Storage | undefined => (typeof localStorage === 'undefined' ? undefined : localStorage)

/** Chess.com and Lichess games are keyed by their URL; anything else by a hash of its moves. */
export function gameKey(headers: PgnHeaders, line: MoveNode[]): string {
  if (headers.Link && isChesscomUrl(headers.Link)) return headers.Link
  if (headers.Site && isLichessUrl(headers.Site)) return lichessGameUrl(headers.Site)
  let h = 0x811c9dc5 // FNV-1a
  for (const ch of line[0].fen + ' ' + line.slice(1).map((n) => n.uci).join(' ')) {
    h ^= ch.charCodeAt(0)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return 'pgn:' + h.toString(16).padStart(8, '0')
}

export function loadReviews(storage = defaultStorage()): Record<string, CachedReview> {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(KEY) ?? '{}')
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    // Reviews of newer Lichess games were saved under their long link: file them under the one the games list uses.
    const reviews: Record<string, CachedReview> = {}
    for (const [key, entry] of Object.entries(parsed as Record<string, CachedReview>)) {
      const k = lichessGameUrl(key)
      if (!reviews[k] || entry.at > reviews[k].at) reviews[k] = entry
    }
    return reviews
  } catch {
    return {}
  }
}

export function saveReview(key: string, entry: CachedReview, storage = defaultStorage()): void {
  saveReviews({ [key]: entry }, storage)
}

/** Saves several reviews at once (one change for the sync to pick up). */
export function saveReviews(entries: Record<string, CachedReview>, storage = defaultStorage()): void {
  try {
    const all = { ...loadReviews(storage), ...entries }
    const keys = Object.keys(all).sort((a, b) => all[b].at - all[a].at)
    const kept = Object.fromEntries(keys.slice(0, REVIEWS_LIMIT).map((k) => [k, all[k]]))
    storage?.setItem(KEY, JSON.stringify(kept))
    markChanged('reviews', storage)
  } catch {
    // Storage full or unavailable: the review just won't be remembered.
  }
}

/** Files reviews under another key, each [from, to]: the newer one stays where there's one under both. */
export function moveReviews(moves: [from: string, to: string][], storage = defaultStorage()): void {
  const all = loadReviews(storage)
  const found = moves.filter(([from, to]) => all[from] && from !== to)
  if (!found.length) return
  for (const [from, to] of found) {
    if (!all[to] || all[from].at > all[to].at) all[to] = all[from]
    delete all[from]
  }
  try {
    storage?.setItem(KEY, JSON.stringify(all))
    markChanged('reviews', storage)
  } catch {
    // Storage unavailable: they're moved next time.
  }
}

/** A score as a review's lines keep it: "31", "#-3". */
export function decodeScore(text: string): Score | undefined {
  if (!text) return undefined
  return text.startsWith('#') ? { type: 'mate', value: Number(text.slice(1)) } : { type: 'cp', value: Number(text) }
}
