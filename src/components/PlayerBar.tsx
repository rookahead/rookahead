import type { Color } from '../lib/evaluation'
import type { Role } from '../lib/material'
import { PieceIcon } from './PieceIcon'

interface Props {
  color: Color
  name: string
  rating?: string
  result?: string
  /** Opponent pieces this player has taken, cheapest first. */
  captured: Role[]
  /** The captured pieces' colour, when `color` is only the avatar's (Cassie's is white whichever side she plays). */
  capturedColor?: Color
  /** Material lead in pawns (0 if level or behind). */
  advantage: number
  /** A clock, shown at the bar's right end (games with a time control). */
  clock?: React.ReactNode
  /** A picture for the avatar (your photo, the computer's mark) instead of the name's initial. */
  avatar?: React.ReactNode
  /** Cassie's own face, on its own (no circle), in place of the avatar. */
  face?: React.ReactNode
  /** What Cassie says, at the bar's right end, before her clock. */
  words?: string
  /** The name opens something about the player (an online opponent's account). */
  onName?: () => void
  /** A short flag after the rating, e.g. "New account". */
  note?: React.ReactNode
  /** A line of its own under the name, in place of the captured pieces (the first-move countdown). */
  sub?: React.ReactNode
}

function Captured({ pieces, color }: { pieces: Role[]; color: Color }) {
  // Group identical pieces so they overlap like a little stack.
  const groups: Role[][] = []
  for (const p of pieces) {
    const last = groups[groups.length - 1]
    if (last?.[0] === p) last.push(p)
    else groups.push([p])
  }
  return (
    <span className="captured" aria-label={`Captured: ${pieces.join(', ') || 'nothing'}`}>
      {groups.map((group, g) => (
        <span key={g} className="captured-group">
          {group.map((role, i) => (
            <span key={i} className="captured-piece">
              <PieceIcon role={role} color={color} />
            </span>
          ))}
        </span>
      ))}
    </span>
  )
}

export function PlayerBar({ color, name, rating, result, captured, capturedColor, advantage, clock, avatar, face, words, onName, note, sub }: Props) {
  const opponent: Color = color === 'white' ? 'black' : 'white'
  return (
    <div className="player-bar">
      {face ? (
        <span className="player-face" aria-hidden>
          {face}
        </span>
      ) : (
        <div className={`player-avatar ${color}`} aria-hidden>
          {avatar ?? name.trim()[0]?.toUpperCase() ?? '?'}
        </div>
      )}
      <div className="player-info">
        <div className="player-name">
          {onName ? (
            <button className="player-username player-name-btn" onClick={onName}>
              {name}
            </button>
          ) : (
            <span className="player-username">{name}</span>
          )}
          {rating && <span className="player-rating">{rating}</span>}
          {note}
          {result && <span className="player-result">{result}</span>}
        </div>
        <div className="player-material">
          {sub ?? (
            <>
              <Captured pieces={captured} color={capturedColor ?? opponent} />
              {advantage > 0 && <span className="material-lead">+{advantage}</span>}
            </>
          )}
        </div>
      </div>
      {words && (
        <p className="player-words" role="status">
          {words}
        </p>
      )}
      {clock}
    </div>
  )
}
