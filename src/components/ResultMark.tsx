import { useId } from 'react'
import { SolidIcon } from './NavIcons'
import { COACH_HEAD } from './RookCoach'

/** A win's cup: a trophy whose rim is the coach's battlements, as wide as his head (its 120 grid). */
export const ROOK_CUP = 'M18 18Q18 12 24 12H36Q40 12 40 16V24H50V16Q50 12 54 12H66Q70 12 70 16V24H80V16Q80 12 84 12H96Q102 12 102 18V42Q102 64 70 69V77H84Q90 77 90 83V88Q90 94 84 94H36Q30 94 30 88V83Q30 77 36 77H50V69Q18 64 18 42Z'

/** How a game went: the rook cup for a win, the coach knocked out (X eyes) for a loss, a handshake for a draw. */
export function ResultMark({ result }: { result: 'win' | 'loss' | 'draw' }) {
  const id = useId()
  if (result === 'draw')
    return (
      <span className="game-res draw">
        <SolidIcon name="draw" />
      </span>
    )
  return (
    <svg className={`game-res ${result}`} viewBox="12 6 96 96" aria-hidden>
      {result === 'win' ? (
        <path d={ROOK_CUP} />
      ) : (
        <>
          <mask id={id}>
            <rect width="120" height="120" fill="#fff" />
            <path d="M37 44L53 60M53 44L37 60M67 44L83 60M83 44L67 60" stroke="#000" strokeWidth="7" strokeLinecap="round" />
          </mask>
          <path d={COACH_HEAD} mask={`url(#${id})`} />
        </>
      )}
    </svg>
  )
}
