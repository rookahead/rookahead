import { useId, type ReactNode } from 'react'
import type { Facts } from '../lib/feed'
import { mileOf } from '../lib/feedGame'
import { SPEED_LABEL, type Speed } from '../lib/speed'
import { FLAME } from './PuzzleIcons'
import { ROOK_CUP } from './ResultMark'
import { SPEED_ICON } from './SpeedIcon'
import { SHIELD } from './Xp'

/** Its rim is a rook's from above: the battlements all the way round. */
const Rim = ({ color }: { color: string }) => (
  <>
    <circle r="99" fill="none" stroke={color} strokeWidth="18" pathLength="80" strokeDasharray="8.7 1.3" strokeDashoffset="4.35" transform="rotate(-90)" />
    <circle r="92" fill={color} />
  </>
)

/** What it's for, in white over the number: drawn around the middle, 40 across. */
function Picture({ what, speed }: Facts): ReactNode {
  if (what === 'wins') return <path d={ROOK_CUP} transform="scale(.4) translate(-60 -53)" />
  if (what === 'legendary')
    return (
      <g transform="translate(0 -1)">
        <path d="M-9-15v18M9-15v18" stroke="#fff" strokeWidth="8" strokeLinecap="round" />
        <circle cx="-9" cy="15" r="4.6" />
        <circle cx="9" cy="15" r="4.6" />
      </g>
    )
  const id = (Object.keys(SPEED_LABEL) as Speed[]).find((s) => SPEED_LABEL[s] === speed)
  return <path fillRule="evenodd" d={what === 'streak' ? FLAME : what === 'xp' ? SHIELD : SPEED_ICON[id ?? 'blitz']} transform="scale(1.75) translate(-12 -12)" />
}

const SQUARES = Array.from({ length: 32 }, (_, i) => [-120 + (i % 4) * 60 + (Math.floor(i / 4) % 2) * 30, -120 + Math.floor(i / 4) * 30])

/** A milestone's coin: its number on a tilted board, in a rook's rim. */
export function Coin({ facts }: { facts: Facts }) {
  const id = useId()
  const [number] = mileOf(facts)
  const size = number.length > 4 ? 50 : number.length > 3 ? 68 : 84
  return (
    <svg className="coin" viewBox="-110 -110 220 220" aria-hidden>
      <clipPath id={id}>
        <circle r="79" />
      </clipPath>
      <Rim color="#a5c2ff" />
      <circle r="84" fill="#7ea4fb" />
      <circle r="79" fill="var(--coin-face, #1b4ef5)" />
      <g clipPath={`url(#${id})`}>
        <g transform="rotate(-12)" fill="#fff" opacity=".075">
          {SQUARES.map(([x, y]) => (
            <rect key={`${x} ${y}`} x={x} y={y} width="30" height="30" />
          ))}
        </g>
      </g>
      <g fill="#fff" transform="translate(0 -45)">
        <Picture {...facts} />
      </g>
      <text y={22 + size * 0.3} textAnchor="middle" fill="#fff" fontSize={size}>
        {number}
      </text>
    </svg>
  )
}

/** Between its two faces, so it has an edge as it turns. */
export const CoinEdge = ({ z }: { z: number }) => (
  <svg className="coin" viewBox="-110 -110 220 220" style={{ transform: `translateZ(${z}px)` }} aria-hidden>
    <Rim color="#3f66c9" />
  </svg>
)
