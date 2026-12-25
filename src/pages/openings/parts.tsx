// What the openings' pages share: how much you know, whose side it is, and the coach's line.
import type { ReactNode } from 'react'
import { CoachFace } from '../../components/CoachFace'
import type { Color } from '../../lib/evaluation'

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

/** How much of a course you know. */
export const KnownBar = ({ known, total }: { known: number; total: number }) => (
  <span className="op-known" aria-hidden>
    <b style={{ width: `${(known / total) * 100}%` }} />
  </span>
)

export const sideName = (side: Color) => (side === 'white' ? 'White' : 'Black')

/** The coach's face and a line beside it. */
export const CoachSays = ({ happy = false, moodKey, children }: { happy?: boolean; moodKey: string; children: ReactNode }) => (
  <div className="home-coach">
    <span className="home-coach-face">
      <CoachFace happy={happy} moodKey={moodKey} />
    </span>
    {children}
  </div>
)
