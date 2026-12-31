// The daily puzzle's parts: its header over everything (who presents it, what to do, its number and day, Share), the day's
// numbers, and its story, with the way to what people said of it.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AvatarFace } from '../../components/UserCard'
import { NavIcon, SolidIcon } from '../../components/NavIcons'
import { Sheet } from '../../components/Sheet'
import { useAccount } from '../../lib/account'
import { askTalk, type DayPeople } from '../../lib/daily'
import type { DailyPicture } from '../../lib/dailyPicture'
import type { Story } from '../../lib/dailyStories'
import { dayDate, dayNumber } from '../../lib/puzzles'
import type { PuzzleProgress } from '../../lib/puzzleStore'
import { DailyShare } from './DailyShare'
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
export function DailyTop({ task, day, open, onToggle, picture }: { /** Empty while the puzzle loads. */ task: string; day: number; open: boolean; onToggle: () => void; picture: DailyPicture | null }) {
  const [sharing, setSharing] = useState(false)
  return (
    <header className="dp-top">
      <img className="dp-us" src="/favicon.svg" alt="" />
      <p className="dp-by">
        Presented by <b>Rookahead</b>
      </p>
      <h1>{task || '\u00a0'}</h1>
      <div className="dp-row">
        <button className="dp-key" onClick={onToggle} aria-expanded={open} title={open ? 'Close the calendar' : 'Other days'}>
          <svg viewBox="0 0 24 24" aria-hidden>
            <rect x="4" y="5.5" width="16" height="14.5" rx="3" />
            <path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4" />
          </svg>
          <span>#{day + 1}</span>
          {dayDate(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })}
        </button>
        <button className="dp-key dp-share" onClick={() => setSharing(true)} disabled={!picture} aria-label="Share" title="Share">
          <SolidIcon name="share" />
        </button>
      </div>
      {sharing && picture && <DailyShare picture={picture} onClose={() => setSharing(false)} />}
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
 * comments, shut until you've finished. On a computer the calendar takes its place, and the comments the whole column's.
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
          {story && after && (
            <>
              <p>
                <b>{solved ? 'Well done!' : 'That was a tough one.'}</b> {story.after[0]}
              </p>
              {story.after.slice(1).map((p) => (
                <p key={p}>{p}</p>
              ))}
            </>
          )}
          {story && !after && story.before.map((p) => <p key={p}>{p}</p>)}
          {story && (
            <div className="dp-from">
              <small>{story.from}</small>
              {over && <button onClick={() => setIntro((v) => !v)}>{intro ? 'See answer' : 'See intro'}</button>}
            </div>
          )}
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

/** How a day went, as the last results' colours: blue solved (only ringed when later), red the solution seen. */
function dayState(progress: PuzzleProgress, n: number, today: number): [string, string] {
  const e = progress.dailyLog?.[n]
  if (e?.result === 'solved') return e.onDay ? ['won', 'solved on the day'] : ['late', 'solved later']
  if (e?.result === 'seen') return ['lost', 'solution seen']
  return n > today ? ['', 'still to come'] : n === today ? ['now', 'today'] : ['', 'not solved']
}

interface CalendarProps {
  progress: PuzzleProgress
  day: number
  today: number
  onPick: (day: number) => void
}

/** The calendar in the story's place; on a phone, in a sheet. */
export function DailyDays({ phone, onClose, ...days }: CalendarProps & { phone: boolean; onClose: () => void }) {
  if (!phone)
    return (
      <div className="dp-card dp-cal">
        <DailyCalendar {...days} />
      </div>
    )
  return (
    <Sheet title="Daily puzzles" bottom onClose={onClose}>
      <div className="dp-sheet">
        <DailyCalendar {...days} />
      </div>
    </Sheet>
  )
}

/** A month of daily puzzles, Sunday first. Any day up to today opens its puzzle. */
function DailyCalendar({ progress, day, today, onPick }: CalendarProps) {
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
  return (
    <div className="dp-calendar">
      <div className="dp-month">
        <button className="icon-btn" onClick={() => turn(-1)} disabled={first <= 0} aria-label="Previous month">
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
          const [cls, state] = dayState(progress, n, today)
          return (
            <li key={n}>
              <button
                className={`${cls} ${n === day ? 'open' : ''}`}
                onClick={() => onPick(n)}
                disabled={n > today || n < 0}
                aria-current={n === day ? 'date' : undefined}
                aria-label={`${dayLabel(n, today)}: ${state}`}
                title={dayLabel(n, today)}
              >
                {i + 1}
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export interface LayoutProps {
  phone: boolean
  top: ReactNode
  board: ReactNode
  facts: ReactNode
  /** The story, or the calendar in its place. */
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
