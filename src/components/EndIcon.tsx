import type { ReactNode } from 'react'
import type { EndKind } from '../lib/gameEnd'
import { SolidGlyph } from './NavIcons'
import { ROOK_CUP } from './ResultMark'
import { COACH_HEAD } from './RookCoach'

// How a game ended, and a move's verdict said in full: a badge stamped on the square's corner, its word sliding out
// from behind it and back, as a Legendary move's name does.

const RED = '#d4433a'
const BLUE = '#1b4ef5'
const GREY = '#6b707b'

/** The knocked-out coach for the side that lost, the rook cup for the winner, a handshake for a draw. */
export const END_COLOR: Record<EndKind, string> = { mate: RED, resign: RED, timeout: RED, winner: BLUE, draw: GREY }

/** The coach's head and the cup, on the badge (their 120 grid). */
const IN_TILE = 'translate(50 50) scale(.66) translate(-60 -53)'

/** How a game ended, drawn as a verdict's badge (ClassIcon). */
export function EndBadge({ kind }: { kind: EndKind }) {
  const tone = END_COLOR[kind]
  return (
    <svg className="class-icon" viewBox="0 0 100 100" aria-hidden>
      <rect x="4" y="4" width="92" height="92" rx="17" fill={tone} stroke="#fff" strokeWidth="6" />
      {kind === 'winner' && <path transform={IN_TILE} d={ROOK_CUP} fill="#fff" />}
      {kind === 'draw' && <SolidGlyph name="draw" x={15} y={15} size={70} fill="#fff" />}
      {tone === RED && (
        <>
          <path transform={IN_TILE} d={COACH_HEAD} fill="#fff" />
          <path transform={IN_TILE} d="M37 44L53 60M53 44L37 60M67 44L83 60M83 44L67 60" fill="none" stroke={RED} strokeWidth="8" strokeLinecap="round" />
        </>
      )}
    </svg>
  )
}

/** Its word goes right when there's room, off the piece; near the right-hand edge it goes left. */
const fitsRight = (left: number, word: string) => left + 22 + word.length * 1.8 <= 100

/** A badge on a square's corner (`left` and `top` in per cent of the board), stamped on, saying its word. */
export function SaidBadge({ left, top, word, tone, ink = '#fff', children }: { left: number; top: number; word: string; tone: string; ink?: string; children: ReactNode }) {
  return (
    <div className={`board-badge said ${left === 87.5 ? 'edge-right' : ''} ${top === 0 ? 'top-row' : ''}`} style={{ left: `${left}%`, top: `${top}%` }}>
      <span className={`board-word ${fitsRight(left, word) ? '' : 'left'}`} style={{ background: tone, color: ink }}>
        {word}
      </span>
      {children}
    </div>
  )
}
