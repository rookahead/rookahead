import { Fragment, useRef, type ReactNode } from 'react'
import { formatScore } from '../lib/evaluation'
import type { Score } from '../lib/uci'

interface Props {
  icon?: ReactNode
  /** Small prefix before the title, e.g. the move number. */
  kicker?: ReactNode
  /** None: the card is only its note (the coach's word on the game). */
  title?: ReactNode
  detail?: ReactNode
  score?: Score | null
  children?: ReactNode
  /** "Report this verdict": a quiet flag ("Disagree?") in the title row, always in the same spot. */
  onReport?: () => void
  /** This verdict has been reported already (this visit). */
  reported?: boolean
  /**
   * Stepping through a review: the title keeps to one line and the note to two, and the actions are
   * one row, Next move always in its right half, so nothing moves from move to move.
   */
  stepping?: boolean
  /** Changes with the move shown: the card stays put and only its words come in again, one after another. */
  textKey?: string
  /** The coach's face: the title and note then sit in its speech bubble beside it. */
  avatar?: ReactNode
}

/** Each word of `text` comes in after the one before it, as if being written; numbered on from `from`. */
function Words({ text, from, quick }: { text: string; from: number; quick: boolean }) {
  if (quick) return <>{text}</>
  let i = from
  return (
    <>
      {text.split(/(\s+)/).map((part, k) =>
        /^\s+$/.test(part) || !part ? (
          <Fragment key={k}>{part}</Fragment>
        ) : (
          <span key={k} className="coach-word" style={{ '--i': i++ } as React.CSSProperties}>
            {part}
          </span>
        ),
      )}
    </>
  )
}

const wordCount = (node: ReactNode) => (typeof node === 'string' ? node.split(/\s+/).filter(Boolean).length : 1)

/** The review's verdict for the current move (or the game): headline, eval and actions. */
/** The coach's lines are new and still learning: said on the coach's own face. */
export const CoachBeta = () => (
  <span className="coach-beta" title="The coach is new: tell us when a line sounds wrong">
    Beta
  </span>
)

export function CoachCard({ icon, kicker, title, detail, score, children, onReport, reported, stepping, textKey, avatar }: Props) {
  // Tapping quickly through the moves: the words just appear, since a blurred animation on each of them,
  // started again with every tap, is what makes fast stepping stutter.
  const seen = useRef({ key: textKey, at: 0, quick: false })
  if (seen.current.key !== textKey) {
    const now = performance.now()
    seen.current = { key: textKey, at: now, quick: now - seen.current.at < 450 }
  }
  const { quick } = seen.current
  // The title's words first, then the note's.
  const typedTitle = textKey !== undefined && typeof title === 'string' ? <Words text={title} from={0} quick={quick} /> : title
  const typedDetail = textKey !== undefined && typeof detail === 'string' ? <Words text={detail} from={wordCount(title)} quick={quick} /> : detail
  const words = (
    <>
      {title !== undefined && (
        <div className="coach-head" key={`head:${textKey}`}>
          {icon}
          {kicker && <span className="coach-kicker">{kicker}</span>}
          <h2 className="coach-title">{typedTitle}</h2>
          {onReport && (
            <button
              className="coach-report"
              onClick={onReport}
              disabled={reported}
              aria-label={reported ? 'Reported' : 'Disagree?'}
              title={reported ? 'Reported. Thanks, we’ll take a look.' : 'Disagree? Think this verdict is wrong? Tell us.'}
            >
              <svg viewBox="0 0 24 24" aria-hidden>
                <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
              </svg>
            </button>
          )}
          {score && <span className="eval-pill">{formatScore(score)}</span>}
        </div>
      )}
      {(detail || stepping) && (
        <p className="coach-detail" key={`note:${textKey}`}>
          {typedDetail}
        </p>
      )}
    </>
  )
  return (
    <div className={`coach${stepping ? ' stepping' : ''}${avatar ? ' speaking' : ''}`}>
      {avatar ? (
        <div className="coach-speech">
          <div className="coach-avatar">
            {avatar}
            <CoachBeta />
          </div>
          <div className="coach-bubble">{words}</div>
        </div>
      ) : (
        words
      )}
      {children && <div className={`coach-actions${stepping ? ' row' : ''}`}>{children}</div>}
    </div>
  )
}
