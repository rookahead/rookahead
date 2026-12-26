import { useId, type ReactNode } from 'react'
import { badgeNo, badgeTitle, type Badge, type BadgeKind } from '../lib/badges'
import { STICKER_EYES, STICKER_PATH, type StickerPiece } from '../lib/stickerShapes'
import { ROOK } from './RookLogo'

// The badges (DESIGN.md, "Player badges"): a metal shield with a ribbon across it. The club's is Cassie, a shield with
// battlements and eyes; the first five supporters' is a heart; the crew's is three of our pieces in one boat. On a 100 grid; the colours are in index.css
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

/** One of our own pieces with its eyes, its middle at `x`, `y`. */
function Piece({ piece, x, y, size, flip = false, line = 2.6, eyes = true }: { piece: StickerPiece; x: number; y: number; size: number; flip?: boolean; line?: number; eyes?: boolean }) {
  const [ex, ey, gap, r] = STICKER_EYES[piece]
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -size : size} ${size}) translate(-32 -32)`}>
      <path className="piece" d={STICKER_PATH[piece]} strokeWidth={line / size} />
      {eyes && [-1, 1].map((side) => <ellipse key={side} className="ink" cx={ex + side * gap * 1.12} cy={ey} rx={r * 1.35} ry={r * 1.96} />)}
    </g>
  )
}

/** Its top edge at `y`, `half` of it each side of the middle. */
function Boat({ y, half }: { y: number; half: number }) {
  const [l, r] = [50 - half, 50 + half]
  return (
    <>
      <path className="boat" d={`M${l} ${y}H${r}C${r - 1} ${y + 12} ${r - 9} ${y + 19} ${r - 15} ${y + 19}H${l + 15}C${l + 9} ${y + 19} ${l + 1} ${y + 12} ${l} ${y}Z`} />
      <path className="plank" d={`M${l + 3} ${y + 7}H${r - 3}`} />
    </>
  )
}

/** The crew's picture: a pawn, a queen and a knight in one boat; beside a name, only the queen. */
function CrewBoat({ small }: { small: boolean }) {
  const id = useId()
  const sea = small ? 72 : 60
  return (
    <>
      <clipPath id={id}>
        <path d={SHIELD} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        {small ? (
          <Piece piece="queen" x={50} y={38} size={1} line={4} eyes={false} />
        ) : (
          <>
            <Piece piece="pawn" x={31} y={38} size={0.66} />
            <Piece piece="knight" x={69} y={37} size={0.66} flip />
            <Piece piece="queen" x={50} y={31} size={0.74} />
          </>
        )}
        <Boat y={small ? 50 : 47} half={small ? 33 : 30} />
        <path className="sea" d={`M8 ${sea}Q15 ${sea - 6} 22 ${sea}T36 ${sea}T50 ${sea}T64 ${sea}T78 ${sea}T92 ${sea}V100H8Z`} />
      </g>
    </>
  )
}

/** The analyst's: what's said of a brilliant move. */
const Speech = ({ at }: { at: string }) => (
  <g transform={at}>
    <path className="ink" d="M50 20C66 20 76 27.5 76 38.5S66 57 50 57C47.4 57 45 56.8 42.7 56.4L31 62.5L33.4 53C27.4 49.8 24 44.6 24 38.5C24 27.5 34 20 50 20Z" />
    <path className="shade" d="M37.5 27.5H46L44.6 41H38.9ZM54 27.5H62.5L61.1 41H55.4Z" />
    <circle className="shade" cx="41.75" cy="47" r="3.5" />
    <circle className="shade" cx="58.25" cy="47" r="3.5" />
  </g>
)

/** The designer's pencil, its point at the bottom. */
const Pencil = ({ x, y, size, turn }: { x: number; y: number; size: number; turn: number }) => (
  <g className="pencil" transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`} strokeWidth={3 / size}>
    <path className="line" d="M-7 -44H7V-6L0 9L-7 -6Z" fill="#ffc64a" />
    <path d="M0 -44H7V-6L3.5 1.5L0 -6Z" fill="#e79b1e" />
    <path d="M-7 -6L0 9L7 -6Q3.5 -9 0 -6Q-3.5 -9 -7 -6Z" fill="#ffe7c4" />
    <path className="ink" d="M-2.6 3.5L0 9L2.6 3.5Z" />
    <path className="line" d="M-7 -44V-49Q-7 -52 -4 -52H4Q7 -52 7 -49V-44Z" fill="#ff8d8d" />
  </g>
)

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
  crew: { large: <CrewBoat small={false} />, small: <CrewBoat small /> },
  analyst: { large: <Speech at="translate(50 38.5) scale(.95) translate(-50 -40)" />, small: <Speech at="translate(50 50) scale(1.12) translate(-50 -41)" /> },
  // Cassie half drawn, and the pencil drawing her.
  designer: {
    large: (
      <>
        <path className="drawn" d="M27 57V28H35V34H42V28H50V34H57V28H65V40" />
        <ellipse cx="40" cy="46" rx="3.2" ry="4.8" fill="#fff" />
        <ellipse cx="53" cy="46" rx="3.2" ry="4.8" fill="#fff" />
        <Pencil x={63} y={50} size={0.62} turn={32} />
      </>
    ),
    small: <Pencil x={38} y={68} size={1.05} turn={36} />,
  },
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

const RIBBON: Record<BadgeKind, string> = { founder: 'FOUNDER', castle: 'CASTLE', crew: 'CREW', analyst: 'ANALYST', tester: 'TESTER', bug: 'HUNTER', designer: 'DESIGNER', first: '#1', supporter: 'SUPPORTER' }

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
      {!small && (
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
