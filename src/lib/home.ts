// Numbers for the home page.
import { clockLabel } from './clock'
import type { PlayedGame } from './games'
import { levelInfo } from './levels'

/** Full moves in a PGN (as players count them): the last move number in the movetext. */
export function movesInPgn(pgn: string): number {
  const movetext = pgn
    .replace(/^\[.*\]\s*$/gm, '')
    .replace(/\{[^}]*\}/g, '')
    .replace(/\([^)]*\)/g, '')
  let last = 0
  for (const m of movetext.matchAll(/(\d+)\.+/g)) last = Math.max(last, Number(m[1]))
  return last
}

/** The letter in a user's avatar. */
export const avatarLetter = (username: string) => (username.trim()[0] ?? '?').toUpperCase()

/** "Oct 17" (this year) or "Oct 17, 2025". */
export function formatDay(epochSeconds: number, now = new Date()): string {
  const d = new Date(epochSeconds * 1000)
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) })
}

const RESULT_LABEL: Record<PlayedGame['result'], string> = { win: 'Won', loss: 'Lost', draw: 'Draw' }

/** The text of one row in "My recent games". */
export function playedRow(game: PlayedGame, now = new Date()) {
  const moves = movesInPgn(game.pgn)
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
  return {
    opponent: `Cassie · Level ${game.level}`,
    rating: String(levelInfo(game.level).rating),
    detail: `${game.color === 'white' ? 'White' : 'Black'} · ${clockLabel(game.clock)} · ${plural(moves, 'move')} · ${formatDay(game.endedAt / 1000, now)}`,
    assists: [game.takebacks && plural(game.takebacks, 'takeback'), game.hints && plural(game.hints, 'hint')].filter(Boolean).join(' · '),
    result: RESULT_LABEL[game.result],
  }
}

/** "Good morning, bijoy" by the hour (0–23); a guest gets no name. Late at night it teases a little. */
export function greeting(hour: number, name?: string | null): string {
  const who = name ? `, ${name}` : ''
  if (hour < 5) return name ? `Up late, ${name}?` : 'Up late?'
  if (hour < 12) return `Good morning${who}`
  if (hour < 17) return `Good afternoon${who}`
  return `Good evening${who}`
}
