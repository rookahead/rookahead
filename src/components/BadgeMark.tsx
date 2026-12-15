import type { ReactNode } from 'react'
import { badgeTitle, type Badge, type BadgeKind } from '../lib/badges'
import { ROOK } from './RookLogo'

// The badges (DESIGN.md, "Player badges"): a metal shield with a ribbon across it. On a 100 grid; the colours are in
// index.css (.badge-mark). Beside a name there's no room for the ribbon, and the pictures are plainer.
const SHIELD = 'M50 7C60 13 73 16.5 87 17V50C87 71 72 85 50 94C28 85 13 71 13 50V17C27 16.5 40 13 50 7Z'
/** Its right half, in the shade. */
const SHADE = 'M50 7C60 13 73 16.5 87 17V50C87 71 72 85 50 94Z'

const Rook = ({ x, y, size }: { x: number; y: number; size: number }) => <path className="ink" fillRule="evenodd" transform={`translate(${x} ${y}) scale(${size})`} d={ROOK} />

const Bug = () => (
  <>
    <path className="legs" d="M41 27L35 20M59 27L65 20M32 45L22 40M32 54H20.5M33 63L24 69M68 45L78 40M68 54H79.5M67 63L76 69" />
    <path
      className="ink"
      d="M38 37A12 12 0 0 1 62 37ZM33 41H48V73.5C39 72.5 32 64.5 32 54C32 49 32.3 44.5 33 41ZM52 41H67C67.7 44.5 68 49 68 54C68 64.5 61 72.5 52 73.5Z"
    />
  </>
)

const PICTURE: Record<BadgeKind, { large: ReactNode; small: ReactNode }> = {
  founder: { large: <Rook x={28.2} y={12.5} size={1.813} />, small: <Rook x={21.8} y={20.8} size={2.35} /> },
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

const RIBBON: Record<BadgeKind, string> = { founder: 'FOUNDER', tester: 'TESTER', bug: 'HUNTER' }

/** One badge, its ribbon across it. `small`: beside a name. */
export function BadgeMark({ badge, small = false }: { badge: Badge; small?: boolean }) {
  const title = badgeTitle(badge)
  return (
    <svg className={`badge-mark ${badge.kind} ${small ? 'small' : ''}`} viewBox="0 0 100 100" role="img" aria-label={title}>
      <title>{title}</title>
      <path className="field" d={SHIELD} />
      <path className="shade" d={SHADE} />
      {PICTURE[badge.kind][small ? 'small' : 'large']}
      <path className="edge" d={SHIELD} />
      {!small && (
        <>
          <path className="fold" d="M2 66L14 63V83L2 86L7 75ZM98 66L86 63V83L98 86L93 75Z" />
          <rect className="ribbon" x="8" y="62" width="84" height="20" rx="4" />
          <text x="50" y="77" textAnchor="middle">
            {badge.no === null ? RIBBON[badge.kind] : `No. ${badge.no}`}
          </text>
        </>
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
