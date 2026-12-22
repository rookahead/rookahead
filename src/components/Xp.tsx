import { useEffect, useState } from 'react'
import { ACCOUNTS_ENABLED, openAccountPage, useAccount } from '../lib/account'
import { useMyXp, useXpGain } from '../lib/myXp'
import { NAV_ITEMS } from '../lib/nav'
import { levelAt, XP_A_DAY, XP_FOR, type XpIcon as Icon } from '../lib/xp'
import { Link } from './Link'
import { Flame } from './PuzzleIcons'
import { NavItemIcon } from './Sidebar'
import { Skel } from './Skeleton'

const num = (n: number) => n.toLocaleString('en-US')

const OUTSIDE = 'M6 3.4H8.8V5.6H10.6V3.4H13.4V5.6H15.2V3.4H18V13C18 17 15.4 19.4 12 20.8C8.6 19.4 6 17 6 13Z'
const HOLE = 'M8.65 9.65H15.35V13.2C15.35 15.6 13.9 17.1 12 18.05C10.1 17.1 8.65 15.6 8.65 13.2Z'

/** Your level's shield, a rook's battlements on top: as soft and as open as the streak's flame. `full`: nothing cut out of it. */
export const Shield = ({ size = 25, full = false }: { size?: number; full?: boolean }) => (
  <svg className="xp-shield" width={size} height={size} viewBox="0 0 24 24" aria-hidden>
    <path fillRule="evenodd" d={full ? OUTSIDE : OUTSIDE + HOLE} />
  </svg>
)

const days = (n: number) => `${n}-day streak`

/** Home's corner: your level and your visit streak (days in a row you've opened Rookahead) in one pill, which opens where your XP came from. A guest has only the streak. */
export function HomeCounts({ streak }: { streak: number }) {
  const xp = useMyXp()
  const flame = (
    <span>
      <Flame size={25} />
      <b>{streak}</b>
    </span>
  )
  if (xp === null)
    return (
      <span className="home-counts" role="img" title={`${days(streak)}: days in a row you've opened Rookahead`} aria-label={days(streak)}>
        {flame}
      </span>
    )
  const label = xp === undefined ? 'Your XP' : `Level ${levelAt(xp).level}, ${days(streak)}`
  return (
    <Link to="/xp" className="home-counts" title={label} aria-label={label}>
      <span className={xp === undefined ? 'waiting' : ''}>
        <Shield />
        {/* Not known yet: two digits' room, so nothing moves when it is. */}
        <b>{xp === undefined ? '00' : levelAt(xp).level}</b>
      </span>
      {flame}
    </Link>
  )
}

const SHOW_MS = 1800

/** What's just been earned, for a moment: only what comes while this is on the page. */
function useJustEarned() {
  const gain = useXpGain()
  const [seen, setSeen] = useState(gain?.n)
  const shown = gain && gain.n !== seen ? gain : null
  useEffect(() => {
    if (!shown) return
    const t = setTimeout(() => setSeen(shown.n), SHOW_MS)
    return () => clearTimeout(t)
  }, [shown])
  return shown
}

/**
 * Your XP in a puzzle's card: your level, a bar to the next, and how far along you are. What a puzzle earns shows at
 * its end as the bar grows; reaching a level fills it first, then the next one starts. A guest has none.
 */
export function XpStrip() {
  const xp = useMyXp()
  const gain = useJustEarned()
  if (xp === null) return null
  const now = levelAt(xp ?? 0)
  const filled = gain && gain.level < now.level
  const level = filled ? gain.level : now.level
  return (
    <div className={`xp-strip ${xp === undefined ? 'waiting' : ''}`} title={xp === undefined ? undefined : `${num(now.need - now.into)} XP to level ${now.level + 1}`}>
      <span className="xp-strip-level">
        <Shield />
        <b>{xp === undefined ? '00' : level}</b>
      </span>
      <Bar key={level} share={filled ? 1 : now.into / now.need} label={`Level ${level}: XP`} into={now.into} need={now.need} />
      {gain ? (
        <em key={gain.n} className="got">
          +{gain.xp}
        </em>
      ) : (
        <em>{xp === undefined ? '000 / 000' : `${num(now.into)} / ${num(now.need)}`}</em>
      )}
    </div>
  )
}

const Bar = ({ share, label, into, need }: { share: number; label: string; into: number; need: number }) => (
  <span className="xp-bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={need} aria-valuenow={into}>
    <i style={{ width: `${share * 100}%` }} />
  </span>
)

/** Your level, large, with the bar to the next. undefined: not known yet. */
export function LevelBar({ total }: { total: number | undefined }) {
  const { level, into, need } = levelAt(total ?? 0)
  const known = total !== undefined
  return (
    <div className="level-bar" aria-busy={!known}>
      <Shield size={62} />
      <div>
        <strong>{known ? `Level ${level}` : <Skel w="96px" h="22px" />}</strong>
        <Bar share={known ? into / need : 0} label={`Level ${level}: XP`} into={into} need={need} />
        <p>
          <span>{known ? `${num(into)} / ${num(need)} XP` : ' '}</span>
          <span>{known && `${num(need - into)} to level ${level + 1}`}</span>
        </p>
      </div>
    </div>
  )
}

const page = (id: string) => NAV_ITEMS.find((i) => i.id === id)!

/** What earned it: the sidebar's icons for reviews, puzzles and games, and the streak's flame for the day's visit. */
export const XpIcon = ({ icon }: { icon: Icon }) => (icon === 'visit' ? <Flame size={20} /> : <NavItemIcon item={page({ review: 'analysis', puzzle: 'puzzles', game: 'play' }[icon])} />)

/** For a guest: XP needs an account to count it. */
export const XpGuest = () =>
  ACCOUNTS_ENABLED ? (
    <section className="home-card your-xp" aria-labelledby="your-xp">
      <h2 id="your-xp">Your XP</h2>
      <p>Reviews, puzzles and games all earn XP. Sign up and yours starts counting.</p>
      <button className="btn accent-btn" onClick={() => openAccountPage('signup')}>
        Sign up
      </button>
    </section>
  ) : null

/** Whether there's an account with a name to count XP for; undefined while it isn't known. */
export function useHasXp(): boolean | undefined {
  const { status, username } = useAccount()
  return status === 'loading' ? undefined : status === 'signed-in' && Boolean(username)
}

export const EarnXp = () => (
  <section className="home-card earn-xp" aria-labelledby="earn-xp">
    <h2 id="earn-xp">How to earn XP</h2>
    <ul>
      {XP_FOR.map(({ what, xp, most, icon }) => (
        <li key={what}>
          <XpIcon icon={icon} />
          <span>{what}</span>
          {most && <small>{most}</small>}
          <b>+{xp}</b>
        </li>
      ))}
      <li className="most">
        <span>Most in a day</span> <b>{XP_A_DAY}</b>
      </li>
    </ul>
  </section>
)
