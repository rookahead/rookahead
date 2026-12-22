// The daily puzzle's card beside the board: the day (opening a calendar of the days), the hearts left, and when the
// next one comes.
import { useEffect, useState, type CSSProperties } from 'react'
import { NavIcon } from '../../components/NavIcons'
import { Flame } from '../../components/PuzzleIcons'
import { XpStrip } from '../../components/Xp'
import { dayDate, dayNumber } from '../../lib/puzzles'
import { DAILY_HEARTS, type PuzzleProgress } from '../../lib/puzzleStore'

const TICK = 'M5 12.5l4.5 4.5L19 7.5'
export const HEART = 'M12 20.8 10.6 19.5C5.4 14.9 2 11.8 2 8a4.9 4.9 0 0 1 5-5 5.5 5.5 0 0 1 5 2.3A5.5 5.5 0 0 1 17 3a4.9 4.9 0 0 1 5 5c0 3.8-3.4 6.9-8.6 11.5z'
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

/** "Nov 28" (with the year when it isn't this one), in UTC: the daily puzzle's own date. */
function dayLabel(day: number, today: number): string {
  const sameYear = dayDate(day).getUTCFullYear() === dayDate(today).getUTCFullYear()
  return dayDate(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC', ...(sameYear ? {} : { year: 'numeric' }) })
}

/** How long the calendar takes to fold away: it stays on screen meanwhile. */
const FOLD_MS = 260

/** Whether the calendar is on screen: while `open`, and for a moment after it closes, to fold away. */
function useFolding(open: boolean): boolean {
  const [shown, setShown] = useState(open)
  if (open && !shown) setShown(true)
  useEffect(() => {
    if (open || !shown) return
    const t = setTimeout(() => setShown(false), FOLD_MS)
    return () => clearTimeout(t)
  }, [open, shown])
  return open || shown
}

/** The time left until the next daily puzzle (UTC midnight), "6h 42m", kept up to date. */
function useNextIn(): string {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 20_000)
    return () => clearInterval(t)
  }, [])
  const minutes = Math.max(0, Math.ceil((dayDate(dayNumber(new Date(now)) + 1).getTime() - 43_200_000 - now) / 60_000))
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`
}

/**
 * The card under Hint: the day's date (tap it for the calendar), the hearts this puzzle has left, and when the next one
 * comes (or, on an earlier day, the way back to today's).
 */
export function DailyScore({ progress, day, today, onPick }: { progress: PuzzleProgress; day: number; today: number; onPick: (day: number) => void }) {
  const [open, setOpen] = useState(false)
  const calendar = useFolding(open)
  const nextIn = useNextIn()
  const left = DAILY_HEARTS - (progress.dailyLog?.[day]?.misses ?? 0)
  return (
    <section className="rp-score dp-card" aria-label="Daily puzzle">
      <div className="rp-score-top">
        <button className="dp-date" onClick={() => setOpen((o) => !o)} aria-expanded={open} title={open ? 'Close the calendar' : 'Other days'}>
          <strong className="puzzle-num">{dayLabel(day, today)}</strong>
          <svg className={open ? 'open' : ''} viewBox="0 0 24 24" aria-hidden>
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
      </div>
      <div className="dp-hearts" role="img" aria-label={`${left} of ${DAILY_HEARTS} hearts left`}>
        {Array.from({ length: DAILY_HEARTS }, (_, i) => (
          <svg key={i} className={i < left ? '' : 'gone'} viewBox="0 0 24 24" aria-hidden>
            <path d={HEART} />
          </svg>
        ))}
        <span>{left ? `${left} ${left === 1 ? 'heart' : 'hearts'} left` : 'No hearts left'}</span>
      </div>
      <XpStrip />
      {calendar && (
        // Opening, the card grows to hold it and its rows grow in one after another, each day from a dot into its
        // tile; closing, it folds back up.
        <div className={`dp-fold ${open ? '' : 'closing'}`}>
          <DailyCalendar progress={progress} day={day} today={today} onPick={onPick} />
        </div>
      )}
      <div className="dp-foot">
        <span>The same puzzle for everyone</span>
        {day === today ? (
          <span>
            Next in <b>{nextIn}</b>
          </span>
        ) : (
          <button className="dp-today" onClick={() => onPick(today)}>
            Back to today
          </button>
        )}
      </div>
    </section>
  )
}

/** A month of daily puzzles, Sunday first: a flame on a day solved on its day, a tick on one solved later; today is
 * ringed. Any day up to today opens its puzzle. */
function DailyCalendar({ progress, day, today, onPick }: { progress: PuzzleProgress; day: number; today: number; onPick: (day: number) => void }) {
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
          <li key={`w${i}`} className="dp-weekday" style={{ '--r': 0 } as CSSProperties} aria-hidden>
            {w}
          </li>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <li key={`b${i}`} aria-hidden />
        ))}
        {Array.from({ length }, (_, i) => {
          const n = first + i
          const e = progress.dailyLog?.[n]
          const solved = e?.result === 'solved'
          const state = solved ? (e.onDay ? 'solved on the day' : 'solved later') : e?.result === 'seen' ? 'solution seen' : n > today ? 'still to come' : 'not solved'
          return (
            <li key={n} style={{ '--r': 1 + Math.floor((lead + i) / 7) } as CSSProperties}>
              <button
                className={`${n === today ? 'today' : ''} ${n === day ? 'open' : ''}`}
                onClick={() => onPick(n)}
                disabled={n > today || n < 0}
                aria-current={n === day ? 'date' : undefined}
                aria-label={`${dayLabel(n, today)}: ${state}`}
                title={dayLabel(n, today)}
              >
                {solved && e.onDay ? (
                  <Flame size={16} />
                ) : solved ? (
                  <svg className="rp-mark" viewBox="0 0 24 24" aria-hidden>
                    <path d={TICK} />
                  </svg>
                ) : (
                  i + 1
                )}
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
