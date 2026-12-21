import { useEffect, useRef, useState } from 'react'
import { cardSeen, closeCard, loadHelp } from '../lib/help'
import { logUse } from '../lib/usage'
import { FACE_PIECES } from './DefaultFace'
import { Link } from './Link'
import { CROSS } from './PeopleIcons'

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

/** The same card across a phone's Home, until it's closed. */
export function HelpBanner() {
  const [closed, setClosed] = useState(() => loadHelp().closed)
  if (closed) return null
  return (
    <section className="help-banner">
      <HelpCard />
      <button
        className="icon-btn"
        onClick={() => {
          closeCard()
          setClosed(true)
        }}
        aria-label="Not now"
      >
        {CROSS}
      </button>
    </section>
  )
}
