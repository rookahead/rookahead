import { useEffect, useMemo, useRef, useState } from 'react'
import { NavIcon } from '../components/NavIcons'
import { PageHeader } from '../components/PageHeader'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { embersPath, FIRE_STEPS, fireStep, flamePath } from '../lib/flame'
import { dayDate, dayNumber, localDayNumber } from '../lib/puzzles'
import { addVisits, loadProgress, saveProgress, visitedDays, visitStreak } from '../lib/puzzleStore'
import { loadReviews } from '../lib/reviewCache'
import { storesReplaced, useStoreVersion } from '../lib/syncBus'
import { daysWithSomethingDone } from '../lib/visits'

const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const MONTH = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' })
const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

/** The fire at each step: how tall and wide it is, and its embers. */
const FIRE = [
  [206, 172, 4],
  [230, 188, 7],
  [252, 204, 11],
  [272, 218, 16],
]
/** The same flame in the list of steps. */
const SMALL = [
  [24, 19],
  [32, 25],
  [41, 31],
  [50, 37],
]
const [CX, BASE] = [150, 286]
/** The moment the first frame shows, before anything moves. */
const STILL = 4

const outer = (w: number, h: number, t: number) => flamePath(CX, BASE, w, h, t, 1)
const inner = (w: number, h: number, t: number) => flamePath(CX, BASE - h * 0.035, w * 0.8, h * 0.74, t * 1.06, 1.7)
/** Where the number stands: on the inner flame's middle, swaying with it. */
const numberAt = (h: number, t: number) => `translate(${(CX + 1.2 * Math.sin(t * 2.2 - 0.8)).toFixed(2)} ${(BASE - h * 0.2).toFixed(2)})`
const small = (i: number, t: number) => {
  const [h, w] = SMALL[i]
  const at = t + i * 3
  return [flamePath(23, 26 + h / 2, w, h, at, 1), flamePath(23, 26 + h / 2, w * 0.6, h * 0.62, at * 1.06, 1.7)]
}
const todays = (t: number) => [flamePath(15, 28, 22, 27, t, 1), flamePath(15, 28, 10, 12, t * 1.06, 1.7)]

const SHOWN_KEY = 'rookahead.streakShown'
/** Whether today's day has been seen joining the streak, on this device. */
function shownToday(today: number): boolean {
  try {
    return localStorage.getItem(SHOWN_KEY) === String(today)
  } catch {
    return true
  }
}

/** Today, kept right on a page left open past midnight (main.tsx notes the visit first). */
function useToday() {
  const [today, setToday] = useState(() => localDayNumber(new Date()))
  useEffect(() => {
    const look = () => document.visibilityState === 'visible' && setToday(localDayNumber(new Date()))
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [])
  return today
}

function Calendar({ came, today, turned }: { came: Set<number>; today: number; turned: boolean }) {
  const now = dayDate(today)
  const [back, setBack] = useState(0)
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1))
  const first = dayNumber(month)
  const length = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate()
  const lead = (month.getUTCDay() + 6) % 7
  const name = `${MONTH.format(month)} ${month.getUTCFullYear()}`
  return (
    <section className="home-card" aria-label="Days you came">
      <div className="streak-month">
        <h2>{name}</h2>
        <div>
          <button className="icon-btn" onClick={() => setBack(back + 1)} disabled={first <= Math.min(today, ...came)} aria-label="Previous month">
            <NavIcon name="prev" />
          </button>
          <button className="icon-btn" onClick={() => setBack(back - 1)} disabled={!back} aria-label="Next month">
            <NavIcon name="next" />
          </button>
        </div>
      </div>
      <div className="streak-days streak-week" aria-hidden>
        {WEEK.map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <ol className="streak-days" aria-label={name}>
        {Array.from({ length: Math.ceil((lead + length) / 7) * 7 }, (_, i) => {
          const day = first + i - lead
          const alt = ((i % 7) + Math.floor(i / 7)) % 2 ? 'alt' : ''
          if (i < lead || i >= lead + length) return <li key={i} className={alt} aria-hidden />
          const on = came.has(day)
          const isToday = day === today
          return (
            <li
              key={i}
              className={`${alt} ${on ? 'on' : ''} ${isToday ? 'now' : ''} ${isToday && turned ? 'turned' : ''}`}
              aria-label={`${DATE.format(dayDate(day))}${on ? ', you came' : ''}`}
              aria-current={isToday ? 'date' : undefined}
            >
              {i - lead + 1}
              {isToday && on && (
                <svg viewBox="0 0 30 30" data-today aria-hidden>
                  {todays(STILL).map((d, k) => (
                    <path key={k} d={d} />
                  ))}
                </svg>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

/** Your streak (/streak): the days in a row you've opened Rookahead, in the fire; the days you came; and how the fire grows. */
export function StreakPage() {
  const phone = useMediaQuery('(max-width: 1140px)')
  const today = useToday()
  const version = `${useStoreVersion('puzzles')}:${useStoreVersion('reviews')}`
  // The days from before they were all kept, as far as they're known, join the visits for good.
  const { progress, grew } = useMemo(() => {
    const kept = loadProgress()
    const all = addVisits(kept, daysWithSomethingDone(kept, loadReviews(), today))
    return { progress: all, grew: all !== kept }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, today])
  useEffect(() => {
    if (!grew) return
    saveProgress(progress)
    storesReplaced(['puzzles'])
  }, [progress, grew])
  const came = useMemo(() => visitedDays(progress.visits).add(today), [progress, today])
  const count = Math.max(1, visitStreak(progress, today))
  const now = dayDate(today)
  const monthStart = dayNumber(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)))
  const inMonth = [...came].filter((d) => d >= monthStart).length

  // The first look each day: yesterday's number, then today's turns over in it and the fire flares.
  const [turn, setTurn] = useState<'before' | 'turned' | null>(() => (count > 1 && !shownToday(today) ? 'before' : null))
  const shown = turn === 'before' ? count - 1 : count
  const step = fireStep(shown)
  const root = useRef<HTMLElement>(null)
  const flare = useRef(0)
  useEffect(() => {
    if (turn !== 'before') return
    const t = setTimeout(() => {
      flare.current = 1
      setTurn('turned')
    }, 700)
    return () => clearTimeout(t)
  }, [turn])
  useEffect(() => {
    try {
      localStorage.setItem(SHOWN_KEY, String(today))
    } catch {
      // Storage unavailable: it plays again next time.
    }
  }, [today])

  // Every flame on the page moves in the one loop. The big one's size eases to its step's.
  const size = useRef<number[] | null>(null)
  useEffect(() => {
    const el = root.current
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame = 0
    let last = 0
    const start = performance.now() - STILL * 1000
    const set = (at: string, d: string[]) => el.querySelectorAll(at).forEach((p, i) => p.setAttribute('d', d[i]))
    const draw = (time: number) => {
      const t = (time - start) / 1000
      const by = Math.min(0.1, last ? t - last : 0)
      last = t
      flare.current = Math.max(0, flare.current - by * 0.66)
      const big = Math.max(0, Math.sin((flare.current * Math.PI) / 1.6))
      const to = FIRE[step]
      size.current = (size.current ?? to).map((n, i) => n + (to[i] - n) * Math.min(1, by * 5))
      const [h0, w0, embers] = size.current
      const h = h0 * (1 + big * 0.12)
      const w = w0 * (1 + big * 0.08)
      set('[data-fire] path', [outer(w, h, t), inner(w, h, t), embersPath(CX, BASE, w, h, t, Math.round(embers + big * 16))])
      el.querySelector('[data-fire] g')?.setAttribute('transform', numberAt(h, t))
      el.querySelectorAll('.streak-steps svg').forEach((svg, i) => {
        const d = small(i, t)
        svg.querySelectorAll('path').forEach((p, k) => p.setAttribute('d', d[k]))
      })
      set('[data-today] path', todays(t))
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [step])

  const [h, w, embers] = FIRE[step]
  const label = shown === 1 ? 'day' : 'days in a row'
  return (
    <div className="home-page">
      <PageHeader phoneOnly back="/" phoneTitle="Streak" />
      <main className="profile friends-page streak-page" ref={root}>
        {!phone && <h1>Streak</h1>}
        <div className="streak-main">
          <section className="home-card streak-fire" aria-label="Your streak">
            <svg viewBox="0 0 300 290" data-fire role="img" aria-label={`${count} ${count === 1 ? 'day' : 'days in a row'}`}>
              <path fill="var(--fire-out)" d={outer(w, h, STILL)} />
              <path fill="var(--fire-in)" d={inner(w, h, STILL)} />
              <path fill="var(--fire-in)" d={embersPath(CX, BASE, w, h, STILL, embers)} />
              <g transform={numberAt(h, STILL)}>
                <text key={shown} className={`${shown > 999 ? 'long' : ''} ${turn === 'turned' ? 'turned' : ''}`}>
                  {shown}
                </text>
              </g>
            </svg>
            <p aria-hidden>{label}</p>
          </section>
          <Calendar came={came} today={today} turned={turn === 'turned'} />
        </div>
        <div className="friends-side">
          <section className="home-card" aria-label="Your days">
            <ul className="streak-list">
              <li>
                <span>Longest streak</span>
                <b>{days(Math.max(count, progress.visits?.best ?? 0))}</b>
              </li>
              <li>
                <span>In {MONTH.format(now)}</span>
                <b>
                  {inMonth} of {days(now.getUTCDate())}
                </b>
              </li>
              <li>
                <span>Days in all</span>
                <b>{came.size}</b>
              </li>
            </ul>
          </section>
          <section className="home-card">
            <h2>Your fire grows</h2>
            <ul className="streak-list streak-steps">
              {FIRE_STEPS.map((s, i) => (
                <li key={s} className={i === step ? 'me' : i > step ? 'far' : ''}>
                  <svg viewBox="0 0 46 52" aria-hidden>
                    {small(i, STILL).map((d, k) => (
                      <path key={k} fill={k ? 'var(--fire-in)' : 'var(--fire-out)'} d={d} />
                    ))}
                  </svg>
                  <span>{days(s)}</span>
                  {i === step ? <small>You</small> : i === step + 1 && <small>{s - shown} to go</small>}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>
    </div>
  )
}
