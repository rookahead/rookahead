// What the openings' pages share: a chapter bar, whose side it is, and the coach's line.
import type { ReactNode } from 'react'
import { CoachFace } from '../../components/CoachFace'
import { courseState, type Course, type OpeningProgress } from '../../lib/courses'
import type { Color } from '../../lib/evaluation'

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

/** The course's chapters side by side, each as long as it has lines, filled as far as you know them. */
export function ChapterBar({ course, progress }: { course: Course; progress: OpeningProgress | undefined }) {
  const { of } = courseState(progress, course)
  return (
    <span className="op-chapters" aria-hidden>
      {course.chapters.map((c) => (
        <i key={c.name} style={{ flex: c.lines.length }}>
          <b style={{ width: `${(c.lines.filter((l) => of(l.id) === 2).length / c.lines.length) * 100}%` }} />
        </i>
      ))}
    </span>
  )
}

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
