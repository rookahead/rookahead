import { useEffect, useId, useState } from 'react'
import { useMyXp, useXpGain } from '../lib/myXp'
import { levelAt } from '../lib/xp'
import { Link } from './Link'

/** A banner hung from a rook's battlements. */
const BANNER = 'M5 2.5H8.4V4.8H10.3V2.5H13.7V4.8H15.6V2.5H19V21.5L12 17.6L5 21.5Z'

const SHOW_MS = 1800

/**
 * Your level, at the top of every page that earns XP: a banner that fills up as you near the next one, and the number.
 * XP you earn shows in the number's place for a moment as the banner rises. Opens the leaderboard.
 */
export function LevelCount() {
  const xp = useMyXp()
  const gain = useXpGain()
  // Only what's earned while this is on the page.
  const [seen, setSeen] = useState(gain?.n)
  const shown = gain && gain.n !== seen ? gain : null
  useEffect(() => {
    if (!shown) return
    const t = setTimeout(() => setSeen(shown.n), SHOW_MS)
    return () => clearTimeout(t)
  }, [shown])
  const clip = useId()
  if (xp === null) return null
  const { level, into, need } = levelAt(xp ?? 0)
  const label = xp === undefined ? 'Your level' : `Level ${level}: ${need - into} XP to level ${level + 1}`
  return (
    <Link to="/leaderboard" className={`home-streak-count home-level ${xp === undefined ? 'waiting' : ''} ${shown ? 'gaining' : ''}`} title={label} aria-label={label}>
      <svg width={26} height={26} viewBox="0 0 24 24" aria-hidden>
        <clipPath id={clip}>
          <rect width="24" height="24" style={{ translate: `0 ${21.5 - 19 * (into / need)}px` }} />
        </clipPath>
        <path className="home-level-back" d={BANNER} />
        {xp !== undefined && <path d={BANNER} clipPath={`url(#${clip})`} />}
      </svg>
      {/* Not known yet: two digits' room, so nothing moves when it is. */}
      <b>{xp === undefined ? '00' : level}</b>
      {shown && (
        <i key={shown.n} className="home-level-gain">
          +{shown.xp}
        </i>
      )}
    </Link>
  )
}
