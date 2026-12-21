import { useId, type ReactNode } from 'react'
import { badgeNo, badgeTitle, type Badge, type BadgeKind } from '../lib/badges'
import { ROOK } from './RookLogo'

// The badges (DESIGN.md, "Player badges"): a metal shield with a ribbon across it. The club's is Cassie, a shield with
// battlements and eyes; the first five supporters' is a heart; the crew's is the rook in gold, light passing over him, with no ribbon. On a 100 grid; the colours are in index.css
// (.badge-mark). Beside a name there's no room for the ribbon, and the pictures are plainer.
const SHIELD = 'M50 7C60 13 73 16.5 87 17V50C87 71 72 85 50 94C28 85 13 71 13 50V17C27 16.5 40 13 50 7Z'
/** Its right half, in the shade. */
const SHADE = 'M50 7C60 13 73 16.5 87 17V50C87 71 72 85 50 94Z'

const WALL = 'M13 9H28V18H41V9H59V18H72V9H87V50C87 71 72 85 50 94C28 85 13 71 13 50Z'
const WALL_SHADE = 'M50 9H59V18H72V9H87V50C87 71 72 85 50 94Z'
/** On a 24 grid. */
const HEART = 'M12 20s-7-4.4-8.9-8.8C1.7 8 3.6 4.5 7 4.5c2 0 3.5 1.1 5 2.8 1.5-1.7 3-2.8 5-2.8 3.4 0 5.3 3.5 3.9 6.7C19 15.6 12 20 12 20z'
const heartAt = (y: number, size: number) => `translate(50 ${y}) scale(${size}) translate(-12 -12.25)`

const Rook = ({ x, y, size }: { x: number; y: number; size: number }) => <path className="ink" fillRule="evenodd" transform={`translate(${x} ${y}) scale(${size})`} d={ROOK} />

/** The beat is the group's: on the path itself, its centre would move the heart too. */
const Beating = ({ at }: { at: string }) => (
  <g className="beat">
    <path className="ink" transform={at} d={HEART} />
  </g>
)

const Bug = () => (
  <>
    <path className="legs" d="M41 27L35 20M59 27L65 20M32 45L22 40M32 54H20.5M33 63L24 69M68 45L78 40M68 54H79.5M67 63L76 69" />
    <path
      className="ink"
      d="M38 37A12 12 0 0 1 62 37ZM33 41H48V73.5C39 72.5 32 64.5 32 54C32 49 32.3 44.5 33 41ZM52 41H67C67.7 44.5 68 49 68 54C68 64.5 61 72.5 52 73.5Z"
    />
  </>
)

/** Between the rook's crown and his neck: his eyes, on their own. */
const ROOK_EYES = ROOK.slice(ROOK.indexOf('ZM') + 1)
/** Nine beams from the middle, 20° each. */
const BEAMS = Array.from({ length: 9 }, (_, i) => {
  const at = (deg: number) => `${(50 + 90 * Math.cos((deg * Math.PI) / 180)).toFixed(1)} ${(48 + 90 * Math.sin((deg * Math.PI) / 180)).toFixed(1)}`
  return `M50 48L${at(i * 40 - 90)}L${at(i * 40 - 70)}Z`
}).join('')

/** The crew's picture: our rook in gold. */
function GoldRook({ small }: { small: boolean }) {
  const id = useId()
  const size = small ? 3.2 : 2.85
  const at = `translate(50 48.5) scale(${size}) translate(-12 -12)`
  return (
    <>
      <defs>
        <clipPath id={`${id}s`}>
          <path d={SHIELD} />
        </clipPath>
        <clipPath id={`${id}r`}>
          <path clipRule="evenodd" transform={at} d={ROOK} />
        </clipPath>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="0.9" y2="1">
          <stop offset="0" stopColor="#fff3b0" />
          <stop offset="0.38" stopColor="#ffd045" />
          <stop offset="1" stopColor="#e88f0a" />
        </linearGradient>
        <linearGradient id={`${id}w`}>
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {!small && <path clipPath={`url(#${id}s)`} d={BEAMS} fill="#fff" fillOpacity="0.09" />}
      <path className="ink" transform={at} d={ROOK_EYES} />
      <path className="gold" fillRule="evenodd" transform={at} d={ROOK} fill={`url(#${id}g)`} strokeWidth={(small ? 6 : 5) / size} />
      <g clipPath={`url(#${id}r)`}>
        <path d="M50 0H100V100H50Z" fill="#b85f00" fillOpacity="0.2" />
        <g transform="skewX(-18)">
          <rect className="glint" x="-14" y="0" width="26" height="100" fill={`url(#${id}w)`} />
        </g>
      </g>
    </>
  )
}

const PICTURE: Record<Exclude<BadgeKind, 'first'>, { large: ReactNode; small: ReactNode }> = {
  founder: { large: <Rook x={28.2} y={12.5} size={1.813} />, small: <Rook x={21.8} y={20.8} size={2.35} /> },
  castle: {
    large: (
      <>
        <ellipse className="ink" cx="38" cy="41" rx="6" ry="9" />
        <ellipse className="ink" cx="62" cy="41" rx="6" ry="9" />
      </>
    ),
    small: (
      <>
        <ellipse className="ink" cx="38" cy="48" rx="7.5" ry="11" />
        <ellipse className="ink" cx="62" cy="48" rx="7.5" ry="11" />
      </>
    ),
  },
  crew: { large: <GoldRook small={false} />, small: <GoldRook small /> },
  supporter: {
    large: <Beating at={heartAt(38.5, 2.5)} />,
    small: <Beating at={heartAt(51, 3.2)} />,
  },
  tester: {
    large: (
      <g transform="translate(50 41) scale(.74) translate(-50 -50)">
        <rect className="ink" x="33" y="22" width="34" height="56" rx="7" />
        <rect className="field" x="38" y="30" width="24" height="39" rx="2.5" />
        <rect className="field" x="45" y="24.8" width="10" height="2.6" rx="1.3" />
        <Rook x={39} y={38.5} size={0.917} />
      </g>
    ),
    small: (
      <g transform="translate(0 -1)">
        <rect className="ink" x="32" y="20" width="36" height="60" rx="9" />
        <rect className="field" x="40.5" y="32" width="19" height="32" rx="2" />
      </g>
    ),
  },
  bug: {
    large: (
      <g transform="translate(50 41) scale(.74) translate(-50 -47.5)">
        <Bug />
      </g>
    ),
    small: (
      <g transform="translate(-6 -4) scale(1.12)">
        <Bug />
      </g>
    ),
  },
}

const RIBBON: Record<Exclude<BadgeKind, 'crew'>, string> = { founder: 'FOUNDER', castle: 'CASTLE', tester: 'TESTER', bug: 'HUNTER', first: '#1', supporter: 'SUPPORTER' }

/** The first five's: the heart itself, edged in gold, the rook in it. */
function Heart({ small }: { small: boolean }) {
  const half = useId()
  const at = small ? heartAt(50, 4.9) : heartAt(48, 5.1)
  return (
    <g className="beat">
      <clipPath id={half}>
        <rect x="50" y="0" width="50" height="100" />
      </clipPath>
      <path className="field" transform={at} d={HEART} />
      <g clipPath={`url(#${half})`}>
        <path className="shade" transform={at} d={HEART} />
      </g>
      {small ? <Rook x={29.6} y={26.9} size={1.7} /> : <Rook x={33.8} y={24.6} size={1.35} />}
      <path className="edge" transform={at} d={HEART} />
    </g>
  )
}

/** One badge, its ribbon across it. `small`: beside a name. */
export function BadgeMark({ badge, small = false }: { badge: Badge; small?: boolean }) {
  const title = badgeTitle(badge)
  return (
    <svg className={`badge-mark ${badge.kind} ${small ? 'small' : ''}`} viewBox="0 0 100 100" role="img" aria-label={title}>
      <title>{title}</title>
      {badge.kind === 'first' ? (
        <Heart small={small} />
      ) : (
        <>
          <path className="field" d={badge.kind === 'castle' ? WALL : SHIELD} />
          <path className="shade" d={badge.kind === 'castle' ? WALL_SHADE : SHADE} />
          {PICTURE[badge.kind][small ? 'small' : 'large']}
          <path className="edge" d={badge.kind === 'castle' ? WALL : SHIELD} />
        </>
      )}
      {!small && badge.kind !== 'crew' && (
        <g transform={badge.kind === 'first' ? 'translate(0 -5)' : undefined}>
          <path className="fold" d="M2 66L14 63V83L2 86L7 75ZM98 66L86 63V83L98 86L93 75Z" />
          <rect className="ribbon" x="8" y="62" width="84" height="20" rx="4" />
          <text x="50" y="77" textAnchor="middle">
            {badge.no === null ? RIBBON[badge.kind] : badgeNo(badge)}
          </text>
        </g>
      )}
    </svg>
  )
}

/** Someone's badges: large on their profile, small beside their name. */
export function Badges({ badges, small = false }: { badges: Badge[]; small?: boolean }) {
  if (!badges.length) return null
  return (
    <span className={small ? 'name-badges' : 'pf-badges'}>
      {badges.map((b) => (
        <BadgeMark key={b.kind} badge={b} small={small} />
      ))}
    </span>
  )
}
