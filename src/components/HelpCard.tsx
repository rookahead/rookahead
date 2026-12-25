import { useEffect, useRef } from 'react'
import { cardSeen } from '../lib/help'
import { logUse } from '../lib/usage'
import { FACE_PIECES } from './DefaultFace'
import { Link } from './Link'

const TITLE = 'Help us get better'

/** The way to the Help us page: pawns carrying the rook, in Play online's navy. In the sidebar over Support; folded to
 *  a button, with a pawn, on the rail and in a short window. */
export function HelpCard({ rail = false }: { rail?: boolean }) {
  const card = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    // Not when the window's too short for it.
    if (card.current?.offsetParent) cardSeen()
  }, [])
  return (
    <Link ref={card} to="/help" className="help-card" aria-label={TITLE} title={rail ? TITLE : undefined} onClick={() => logUse('help', 'card')}>
      <svg viewBox="0 0 24 24" aria-hidden>
        <path d={FACE_PIECES.pawn} />
      </svg>
      <span className="help-card-words">
        Help us <span>get better</span>
      </span>
    </Link>
  )
}
