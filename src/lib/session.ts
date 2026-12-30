// The game open in Analysis, saved so a refresh (or a game picked on the home page) lands in it.
import type { PositionEval } from '../hooks/useAnalysis'
import type { MoveClass } from './classify'
import type { Color } from './evaluation'

export const SESSION_KEY = 'rookahead.session.v1'

export interface Session {
  pgn: string
  orientation: Color
  /** A game the player only watched (pasted as "Neither"): the coach names the sides. */
  watching?: boolean
  /** Opened from a share link: "You" in it is whoever shared it. */
  shared?: boolean
  /** Moves played on a clean board (Analyze, New board), not a game: Game review doesn't reopen them. */
  board?: boolean
  currentPly: number
  evals: Record<string, PositionEval>
  /** A shared review's verdicts, in main-line order: they override the classifier's. */
  classes?: (MoveClass | null)[]
  /** Start a review on arrival (a game picked on the home page). Cleared once read. */
  review?: boolean
  /** That review was cut off by the page going away: it starts again by itself, but only once. */
  resumed?: boolean
  /** Open on the engine rather than the review (a position loaded on another page). Cleared once read, but kept for a puzzle. */
  engine?: boolean
  /** A reviewed game just picked from your games: a phone runs through it before the report. Cleared once read. */
  replay?: boolean
  /** When the game was last worked on (ms): Game review reopens it only while it's recent. */
  seenAt?: number
  /** The page that sent the game here (Play, for a game just played): the review offers the way back to it. */
  from?: string
}

export function readSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}

export function writeSession(session: Session): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  } catch {
    // Storage full or unavailable — not fatal.
  }
}

/**
 * What's saved of a game's review. Only a finished one's evals: half of them would open as a finished review with no
 * accuracy. One cut off (a reload, or a phone short of memory) starts again on the way back, unless it already has
 * (`resumed`): a phone that can't get through it would go round and round.
 */
export function savedReview(status: 'idle' | 'running' | 'done', evals: Session['evals'], resumed: boolean): Pick<Session, 'evals' | 'review' | 'resumed'> {
  if (status === 'done') return { evals }
  return status === 'running' && !resumed ? { evals: {}, review: true, resumed: true } : { evals: {} }
}

/** How long a game counts as the one you were just on, for Game review from the menu. */
export const RECENT_MS = 30 * 60 * 1000

/** The saved game has moves and was worked on in the last half hour: Game review reopens it. */
export const recentGame = (now = Date.now()): boolean => isRecent(readSession(), now)

export function isRecent(s: Session | null, now: number): boolean {
  if (!s?.seenAt || s.board || now - s.seenAt >= RECENT_MS) return false
  // Any move in the movetext (after the headers).
  return /\d+\.\s*[a-hKQRBNO]/.test(s.pgn.replace(/\[[^\]]*\]/g, ''))
}
