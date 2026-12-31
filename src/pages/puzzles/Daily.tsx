// The daily puzzle's parts: its header over everything (who presents it, what to do, its number and day, Share), the day's
// numbers, and its story, with the way to what people said of it.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ROOK_CUP } from '../../components/ResultMark'
import { AvatarFace } from '../../components/UserCard'
import { NavIcon, SolidIcon } from '../../components/NavIcons'
import { Flame } from '../../components/PuzzleIcons'
import { closeWindow, WindowDialog } from '../../components/WindowDialog'
import { useAccount } from '../../lib/account'
import { askTalk, type DayPeople } from '../../lib/daily'
import type { Story } from '../../lib/dailyStories'
import { dailyNumber, dayDate, dayNumber, FIRST_DAILY } from '../../lib/puzzles'
import { PUZZLE_PIECE } from '../../lib/nav'
import type { PuzzleProgress } from '../../lib/puzzleStore'
import { Discussion, FaceOf } from './DailyTalk'
import { PuzzleLayout } from './shared'

/** Today's number (UTC), and the time left until the next puzzle, "6h 42m", both kept up to date. */
export function useToday(): { today: number; nextIn: string } {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 20_000)
    return () => clearInterval(t)
  }, [])
  const today = dayNumber(new Date(now))
  const minutes = Math.max(0, Math.ceil((dayDate(today + 1).getTime() - 43_200_000 - now) / 60_000))
  return { today, nextIn: `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m` }
}

/** The puzzle's header, the same from start to finish. Its day opens the calendar. */
export function DailyTop({ task, day, onDays, onShare }: { /** Empty while the puzzle loads. */ task: string; day: number; onDays: () => void; /** Null while the puzzle loads. */ onShare: (() => void) | null }) {
  return (
    <header className="dp-top">
      <img className="dp-us" src="/favicon.svg" alt="" />
      <p className="dp-by">
        Presented by <b>Rookahead</b>
      </p>
      <h1>{task || '\u00a0'}</h1>
      <div className="dp-row">
        <button className="dp-key" onClick={onDays} aria-haspopup="dialog" title="Other days">
          <svg viewBox="0 0 24 24" aria-hidden>
            <rect x="4" y="5.5" width="16" height="14.5" rx="3" />
            <path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4" />
          </svg>
          <span>#{dailyNumber(day)}</span>
          {dayDate(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })}
          <svg className="dp-down" viewBox="0 0 24 24" aria-hidden>
            <path d="M6 9.5l6 6 6-6" />
          </svg>
        </button>
        <button className="dp-key dp-share" onClick={() => onShare?.()} disabled={!onShare} aria-label="Share" title="Share">
          <SolidIcon name="share" />
        </button>
      </div>
    </header>
  )
}

/** How long it's still the day's puzzle (or until the next one, once you're done), and who solved it. */
export function DailyFacts({ over, solved, people, nextIn }: { over: boolean; solved: boolean; people: DayPeople | false | undefined; /** Null on an earlier day. */ nextIn: string | null }) {
  const { status, account } = useAccount()
  const me = solved && status === 'signed-in'
  // You're counted from the moment you solve it.
  const count = people ? people.solved + (solved && !people.mine ? 1 : 0) : null
  // (None for a guest who's the only one, or when they're all private.)
  const faces = people ? people.who.slice(0, me ? 3 : 4) : []
  return (
    <dl className="rp-facts dp-facts">
      {nextIn && (
        <div>
          <dt>{over ? 'Next puzzle in' : 'Time left'}</dt>
          <dd>{nextIn}</dd>
        </div>
      )}
      <div>
        <dt>Solved by</dt>
        <dd>
          {people && count ? (
            <>
              {(me || faces.length > 0) && (
                <span className="dp-faces">
                  {me && (
                    <span className="user-avatar" aria-hidden>
                      <AvatarFace account={account} />
                    </span>
                  )}
                  {faces.map((p) => (
                    <FaceOf key={p.username} who={p} />
                  ))}
                </span>
              )}
              {solved && count === 1 ? <span className="dp-words">{nextIn ? 'You, first today' : 'You'}</span> : count.toLocaleString('en-US')}
            </>
          ) : (
            <span className="dp-words">{people ? 'Nobody yet' : people === false ? '–' : ''}</span>
          )}
        </dd>
      </div>
    </dl>
  )
}

const Lock = () => (
  <svg className="dp-lock" viewBox="0 0 24 24" aria-hidden>
    <path d="M7 10V8a5 5 0 0 1 10 0v2h.5A2.5 2.5 0 0 1 20 12.5v6a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 18.5v-6A2.5 2.5 0 0 1 6.5 10zm2.4 0h5.2V8a2.6 2.6 0 0 0-5.2 0z" />
  </svg>
)

/**
 * The puzzle's story: a note before you solve it, another after, which you can turn between; and under it the way to the
 * comments, shut until you've finished. On a computer they take the whole column's place.
 */
export function DailyStory({ story, day, over, solved, people, phone }: { story: Omit<Story, 'line'> | null; day: number; over: boolean; solved: boolean; people: DayPeople | false | undefined; phone: boolean }) {
  const [open, setOpen] = useState(false)
  const [intro, setIntro] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const shut = useCallback(() => {
    setOpen(false)
    // (Out of sight under the comments until they've gone.)
    requestAnimationFrame(() => button.current?.focus({ preventScroll: true }))
  }, [])
  const after = over && !intro
  const count = people ? people.comments : 0
  return (
    <>
      <section className="dp-card">
        <div className="dp-story">
          {story && over && (
            <h2>
              {solved && (
                <svg viewBox="12 6 96 96" aria-hidden>
                  <path d={ROOK_CUP} />
                </svg>
              )}
              {solved ? 'Congrats, you solved it!' : 'That was a tough one.'}
              <button onClick={() => setIntro((v) => !v)}>{intro ? 'See answer' : 'See intro'}</button>
            </h2>
          )}
          {story && (after ? story.after : story.before).map((p) => <p key={p}>{p}</p>)}
          {story && <small>{story.from}</small>}
        </div>
        <button ref={button} className="dp-open" disabled={!over} onPointerEnter={() => over && void askTalk(day)} onClick={() => setOpen(true)} title={over ? undefined : 'Opens when you finish'}>
          <SolidIcon name="chat" />
          Comments {count > 0 && <span>{count}</span>}
          <i>
            {over && people && (
              <span className="dp-faces">
                {people.talkers.map((p) => (
                  <FaceOf key={p.username} who={p} />
                ))}
              </span>
            )}
            {over ? <NavIcon name="next" /> : <Lock />}
          </i>
        </button>
      </section>
      {open && <Discussion day={day} may={people ? people.may : true} phone={phone} from={button} onClose={shut} />}
    </>
  )
}

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

/** "Nov 28" (with the year when it isn't this one), in UTC: the daily puzzle's own date. */
function dayLabel(day: number, today: number): string {
  const sameYear = dayDate(day).getUTCFullYear() === dayDate(today).getUTCFullYear()
  return dayDate(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC', ...(sameYear ? {} : { year: 'numeric' }) })
}

/** How a day went: solved at the first try (no wrong move, no hint), solved, or not yet. */
type DayMark = 'first' | 'solved' | 'open'
const MARKS: [DayMark, string][] = [
  ['first', 'First try'],
  ['solved', 'Solved'],
  ['open', 'Unsolved'],
]

/** None on days still to come, or from before the first daily puzzle. */
function dayMark(progress: PuzzleProgress, n: number, today: number): DayMark | null {
  if (n < FIRST_DAILY || n > today) return null
  const e = progress.dailyLog?.[n]
  return e?.result !== 'solved' ? 'open' : e.misses ? 'solved' : 'first'
}

const Mark = ({ of }: { of: DayMark }) => (
  <i className={`dp-mark ${of}`}>
    {of === 'first' ? (
      <Flame size={22} />
    ) : of === 'solved' ? (
      <svg viewBox="0 0 24 24" aria-hidden>
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    ) : (
      <svg viewBox="8 16 216 208" aria-hidden>
        <path d={PUZZLE_PIECE} />
      </svg>
    )}
  </i>
)

/** The calendar: a month of daily puzzles, Sunday first, in a window. Any day up to today opens its puzzle. */
export function DailyDays({ progress, day, today, onPick, onClose }: { progress: PuzzleProgress; day: number; today: number; onPick: (day: number) => void; onClose: () => void }) {
  const [month, setMonth] = useState(() => {
    const d = dayDate(day)
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() }
  })
  const first = dayNumber(new Date(Date.UTC(month.y, month.m, 1)))
  const length = new Date(Date.UTC(month.y, month.m + 1, 0)).getUTCDate()
  const lead = dayDate(first).getUTCDay()
  const last = dayDate(today)
  const latest = month.y > last.getUTCFullYear() || (month.y === last.getUTCFullYear() && month.m >= last.getUTCMonth())
  const turn = (by: number) => setMonth(({ y, m }) => ({ y: y + Math.floor((m + by) / 12), m: (((m + by) % 12) + 12) % 12 }))
  const name = dayDate(first).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const marks = Array.from({ length }, (_, i) => dayMark(progress, first + i, today))
  const count = (of: DayMark) => marks.filter((m) => m === of).length
  return (
    <WindowDialog title="Daily puzzles" className="dp-calendar" onClose={onClose}>
      <div className="dp-month">
        <button className="icon-btn" onClick={() => turn(-1)} disabled={first <= FIRST_DAILY} aria-label="Previous month">
          <NavIcon name="prev" />
        </button>
        <span>{name}</span>
        <button className="icon-btn" onClick={() => turn(1)} disabled={latest} aria-label="Next month">
          <NavIcon name="next" />
        </button>
      </div>
      <ol className="dp-days" aria-label={name}>
        {WEEKDAYS.map((w, i) => (
          <li key={`w${i}`} className="dp-weekday" aria-hidden>
            {w}
          </li>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <li key={`b${i}`} aria-hidden />
        ))}
        {Array.from({ length }, (_, i) => {
          const n = first + i
          const mark = marks[i]
          return (
            <li key={n}>
              <button
                className={`${n === day ? 'open' : ''} ${n === today ? 'now' : ''}`}
                onClick={(e) => {
                  closeWindow(e.currentTarget.closest('dialog'))
                  onPick(n)
                }}
                disabled={n > today || n < FIRST_DAILY}
                aria-current={n === day ? 'date' : undefined}
                aria-label={`${dayLabel(n, today)}${mark ? `: ${MARKS.find(([m]) => m === mark)![1].toLowerCase()}` : ''}`}
              >
                {i + 1}
                {mark && <Mark of={mark} />}
              </button>
            </li>
          )
        })}
      </ol>
      <p className="dp-marks">
        {MARKS.map(([of, name]) => (
          <span key={of}>
            <Mark of={of} />
            {name} <b>{count(of)}</b>
          </span>
        ))}
      </p>
    </WindowDialog>
  )
}

export interface LayoutProps {
  phone: boolean
  top: ReactNode
  board: ReactNode
  facts: ReactNode
  /** The story. */
  card: ReactNode
  foot: ReactNode
}

/** The page: on a computer everything's beside the board, as tall as it; on a phone the header is over it and the few buttons at the screen's foot. */
export const DailyLayout = ({ phone, top, board, facts, card, foot }: LayoutProps) => (
  <PuzzleLayout className="puzzle-rated rated-page daily-page" head={null} bare above={phone && top} board={board}>
    {phone ? (
      <>
        <div className="rp-under-board">
          {facts}
          {card}
        </div>
        <div className="rp-bar-foot">
          <div className="dp-foot">{foot}</div>
        </div>
      </>
    ) : (
      <>
        {top}
        {facts}
        {card}
        <div className="dp-foot">{foot}</div>
      </>
    )}
  </PuzzleLayout>
)
