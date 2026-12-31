// The daily puzzle's parts: its header over everything (who presents it, what to do, its number and day, Share), the day's
// numbers, and its story, with the way to what people said of it.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { MenuButton } from '../../components/GearMenu'
import { DOTS } from '../../components/PeopleIcons'
import { ResultMark, ROOK_CUP } from '../../components/ResultMark'
import { AvatarFace } from '../../components/UserCard'
import { NavIcon, SolidIcon } from '../../components/NavIcons'
import { FLAME } from '../../components/PuzzleIcons'
import { closeWindow, WindowDialog } from '../../components/WindowDialog'
import { useAccount } from '../../lib/account'
import { askTalk, type DayPeople } from '../../lib/daily'
import type { Story } from '../../lib/dailyStories'
import { dailyNumber, dayDate, dayNumber, FIRST_DAILY } from '../../lib/puzzles'
import type { PuzzleProgress } from '../../lib/puzzleStore'
import { Discussion, FaceOf } from './DailyTalk'
import { CassieFace, PuzzleLayout } from './shared'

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

const CALENDAR = (
  <svg viewBox="0 0 24 24" aria-hidden>
    <rect x="4" y="5.5" width="16" height="14.5" rx="3" />
    <path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4" />
  </svg>
)

const dateOf = (day: number) => dayDate(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })

interface TopProps {
  /** Empty while the puzzle loads. */
  task: string
  day: number
  onDays: () => void
  /** Null while the puzzle loads, as is the next. */
  onPicture: (() => void) | null
  onSend: (() => void) | null
}

/** On a phone: which one it is, beside Back (what to do is on its note); sharing it and the calendar are behind the dots (`slot`, in the bar). */
export function DailyBar({ day, onDays, onPicture, onSend, slot }: Omit<TopProps, 'task'> & { slot?: HTMLElement | null }) {
  const rows = [
    { label: 'Share', icon: <SolidIcon name="share" />, onClick: () => onSend?.(), disabled: !onSend },
    { label: 'Share image', icon: <SolidIcon name="picture" />, onClick: () => onPicture?.(), disabled: !onPicture },
    { label: 'Puzzle calendar', icon: <span className="dp-line">{CALENDAR}</span>, onClick: onDays },
  ]
  return (
    <header className="dp-bar">
      <h1>Daily puzzle</h1>
      <p>
        <b>#{dailyNumber(day)}</b> • {dateOf(day)}
      </p>
      {slot && createPortal(<MenuButton className="icon-btn dp-dots" name="More" icon={DOTS} rows={rows} />, slot)}
    </header>
  )
}

/** The puzzle's header, the same from start to finish. Its day opens the calendar. */
export function DailyTop({ task, day, onDays, onPicture, onSend }: TopProps) {
  return (
    <header className="dp-top">
      <img className="dp-us" src="/favicon.svg" alt="" />
      <p className="dp-by">
        Presented by <b>Rookahead</b>
      </p>
      <h1>{task || '\u00a0'}</h1>
      <div className="dp-row">
        <button className="dp-key" onClick={onDays} aria-haspopup="dialog" title="Other days">
          {CALENDAR}
          <span>#{dailyNumber(day)}</span>
          <i />
          {dateOf(day)}
          <svg className="dp-down" viewBox="0 0 24 24" aria-hidden>
            <path d="M6 9.5l6 6 6-6" />
          </svg>
        </button>
        <button className="dp-key dp-share" onClick={() => onPicture?.()} disabled={!onPicture} aria-label="Share image" title="Share image">
          <SolidIcon name="picture" />
        </button>
        <button className="dp-key dp-share" onClick={() => onSend?.()} disabled={!onSend} aria-label="Share" title="Share">
          <SolidIcon name="share" />
        </button>
      </div>
    </header>
  )
}

/** How long it's still the day's puzzle (or until the next one, once you're done), and who solved it. */
export function DailyFacts({ over, solved, people, nextIn, children }: { over: boolean; solved: boolean; people: DayPeople | false | undefined; /** Null on an earlier day. */ nextIn: string | null; /** A phone's way to the comments, beside them; there's less room for the rest. */ children?: ReactNode }) {
  const { status, account } = useAccount()
  const me = solved && status === 'signed-in'
  // You're counted from the moment you solve it.
  const count = people ? people.solved + (solved && !people.mine ? 1 : 0) : null
  // (None for a guest who's the only one, or when they're all private.)
  const faces = people ? people.who.slice(0, (children ? 2 : 4) - (me ? 1 : 0)) : []
  const facts = (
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
              {solved && count === 1 ? <span className="dp-words">{nextIn && !children ? 'You, first today' : 'You'}</span> : count.toLocaleString('en-US')}
            </>
          ) : (
            <span className="dp-words">{people ? 'Nobody yet' : people === false ? '–' : ''}</span>
          )}
        </dd>
      </div>
    </dl>
  )
  return children ? (
    <div className="dp-stats">
      {facts}
      {children}
    </div>
  ) : (
    facts
  )
}

const Lock = () => (
  <svg className="dp-lock" viewBox="0 0 24 24" aria-hidden>
    <path d="M7 10V8a5 5 0 0 1 10 0v2h.5A2.5 2.5 0 0 1 20 12.5v6a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 18.5v-6A2.5 2.5 0 0 1 6.5 10zm2.4 0h5.2V8a2.6 2.6 0 0 0-5.2 0z" />
  </svg>
)

interface StoryProps {
  story: Omit<Story, 'line'> | null
  over: boolean
  solved: boolean
}

interface NoteProps extends StoryProps {
  /** What to do: the note's heading until it's over. */
  task: string
  /** The last move wasn't it. */
  wrong: boolean
}

export const WrongMove = () => <p className="dp-wrong">Not the right move. Try again.</p>

/** What it says: a note before you solve it, another after, which you can turn between. `head`: over the first; `from`: the game under it. */
function Words({ story, over, solved, head, from = true }: StoryProps & { head?: ReactNode; from?: boolean }) {
  const [intro, setIntro] = useState(false)
  if (!story) return head
  return (
    <>
      {!over && head}
      {over && (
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
      {(over && !intro ? story.after : story.before).map((p) => (
        <p key={p}>{p}</p>
      ))}
      {from && <small>{story.from}</small>}
    </>
  )
}

/** The whole game it's from, in Game review: who played, and how it ended. `cup`: a phone's, like the way to review a game you've played. */
function GameButton({ story, cup, onClick }: { story: Pick<Story, 'from' | 'game'>; cup?: boolean; onClick: () => void }) {
  return (
    <button className="dp-game" onClick={onClick}>
      {cup && <ResultMark result="win" />}
      <span>
        <b>Play through the game</b>
        <small>
          <span>{story.from.split(' • ')[0]}</span> • {story.game!.split(' ').at(-1)!.replace('-', '–')}
        </small>
      </span>
      <NavIcon name="next" />
    </button>
  )
}

/** The comments, and the button that opens them, shut until you've finished. */
function useTalkButton(day: number, over: boolean) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const shut = useCallback(() => {
    setOpen(false)
    // (Out of sight under the comments until they've gone.)
    requestAnimationFrame(() => button.current?.focus({ preventScroll: true }))
  }, [])
  return { open, shut, button, props: { ref: button, disabled: !over, onPointerEnter: () => over && void askTalk(day), onClick: () => setOpen(true), title: over ? undefined : 'Opens when you finish' } }
}

/** A phone's way to the comments: a number like those beside it. They come up from the screen's foot. */
export function DailyTalkKey({ day, over, people }: { day: number; over: boolean; people: DayPeople | false | undefined }) {
  const { open, shut, button, props } = useTalkButton(day, over)
  return (
    <>
      <button className="dp-talk" {...props} aria-label={people && people.comments ? `Comments: ${people.comments}` : 'Comments'}>
        <span className={over ? '' : 'shut'}>
          <SolidIcon name="comments" />
          {!over && <Lock />}
        </span>
        {people ? people.comments : ''}
      </button>
      {open && <Discussion day={day} may={people ? people.may : true} phone from={button} onClose={shut} />}
    </>
  )
}

/**
 * The puzzle's story, and under it the whole game and the comments, which take the whole column's place.
 */
export function DailyStory({ story, day, over, solved, people, onGame }: StoryProps & { day: number; people: DayPeople | false | undefined; /** The game it's from, once you've finished. */ onGame?: () => void }) {
  const { open, shut, button, props } = useTalkButton(day, over)
  const count = people ? people.comments : 0
  return (
    <>
      <section className="dp-card">
        <div className="dp-story">
          <Words story={story} over={over} solved={solved} from={!onGame} />
        </div>
        {story && onGame && <GameButton story={story} onClick={onGame} />}
        <button className="dp-open" {...props}>
          <SolidIcon name="comments" />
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
      {open && <Discussion day={day} may={people ? people.may : true} phone={false} from={button} onClose={shut} />}
    </>
  )
}

const By = () => (
  <span className="dp-by-row">
    <img src="/favicon.svg" alt="" />
    <span>
      Presented by <b>Rookahead</b>
    </span>
  </span>
)

/**
 * A phone's story: as much of it as there's room for under the board. More lifts it over the page, whole, with the game
 * it's from and playing on from here against the computer.
 */
export function DailyNote({ story, over, solved, task, wrong, onGame, onPlay }: NoteProps & { onGame?: () => void; onPlay?: () => void }) {
  const card = useRef<HTMLElement>(null)
  const text = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [cut, setCut] = useState(false)
  const head = wrong ? <WrongMove /> : <h2>{task || '\u00a0'}</h2>
  useLayoutEffect(() => {
    const el = text.current!
    const see = () => setCut(el.scrollHeight > el.clientHeight + 2)
    see()
    const seen = new ResizeObserver(see)
    seen.observe(el)
    return () => seen.disconnect()
  }, [story, over, wrong])
  return (
    <>
      <section ref={card} className="dp-card dp-note">
        <div ref={text} className={`dp-story ${cut ? 'cut' : ''}`}>
          <Words story={story} over={over} solved={solved} head={head} />
        </div>
        <footer>
          <By />
          {story && (cut || onGame || onPlay) && (
            <button className="dp-more" onClick={() => setOpen(true)} aria-haspopup="dialog">
              More
            </button>
          )}
        </footer>
      </section>
      {open && <NoteWindow from={card} head={head} story={story} over={over} solved={solved} onGame={onGame} onPlay={onPlay} onClose={() => setOpen(false)} />}
    </>
  )
}

/** The note, whole: it rises out of its card, its foot staying where it was, over the page out of focus. */
function NoteWindow({ from, head, story, over, solved, onGame, onPlay, onClose }: StoryProps & { from: RefObject<HTMLElement | null>; head: ReactNode; onGame?: () => void; onPlay?: () => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const rise = useRef<Animation | null>(null)
  useLayoutEffect(() => {
    const el = dialog.current!
    const card = from.current!.getBoundingClientRect()
    if (!el.open) el.showModal()
    el.style.left = `${card.left}px`
    el.style.width = `${card.width}px`
    el.style.bottom = `${innerHeight - card.bottom}px`
    el.style.minHeight = `${card.height}px`
    el.style.maxHeight = `calc(${card.bottom - 10}px - var(--safe-top, 0px))`
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const by = card.top - el.getBoundingClientRect().top
    rise.current = el.animate(
      [
        { transform: `translateY(${by}px)`, clipPath: `inset(0 0 ${by}px round 10px)` },
        { transform: 'none', clipPath: 'inset(0 0 0 round 10px)' },
      ],
      { duration: 340, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'both' },
    )
    return () => rise.current?.cancel()
  }, [from])
  const shut = () => {
    const el = dialog.current!
    if ('closing' in el.dataset) return
    el.dataset.closing = ''
    const back = rise.current
    if (!back) return el.close()
    back.updatePlaybackRate(-1.35)
    back.play()
    back.onfinish = () => el.close()
  }
  return (
    <dialog
      ref={dialog}
      className="dp-note-window"
      aria-label="About this puzzle"
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault()
        shut()
      }}
      onClick={(e) => e.target === dialog.current && shut()}
    >
      <div className="dp-note">
        <div className="dp-story">
          <Words story={story} over={over} solved={solved} head={head} from={!onGame} />
        </div>
        <footer>
          <By />
          <button className="dp-more" onClick={shut}>
            Close
          </button>
        </footer>
        {(onGame || onPlay) && (
          <div className="dp-note-acts">
            {onPlay && (
              <button className="rp-btn" onClick={onPlay}>
                <CassieFace />
                Play against computer
              </button>
            )}
            {story && onGame && <GameButton cup story={story} onClick={onGame} />}
          </div>
        )}
      </div>
    </dialog>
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
const MARKS: Record<DayMark, string> = { first: 'first try', solved: 'solved', open: 'unsolved' }

/** None on days still to come, or from before the first daily puzzle. */
function dayMark(progress: PuzzleProgress, n: number, today: number): DayMark | null {
  if (n < FIRST_DAILY || n > today) return null
  const e = progress.dailyLog?.[n]
  return e?.result !== 'solved' ? 'open' : e.misses ? 'solved' : 'first'
}

const Mark = ({ of }: { of: DayMark }) =>
  of === 'open' ? null : (
    <svg className={of} viewBox="0 0 24 24" aria-hidden>
      <path d={of === 'first' ? FLAME : 'M5 12.5l4.5 4.5L19 7.5'} />
    </svg>
  )

/** The calendar: a month of daily puzzles on a chessboard, Sunday first, in a window. Any day up to today opens its puzzle. */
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
  return (
    <WindowDialog title="Puzzle calendar" className="dp-calendar" onClose={onClose}>
      <div className="dp-month">
        <button className="icon-btn" onClick={() => turn(-1)} disabled={first <= FIRST_DAILY} aria-label="Previous month">
          <NavIcon name="prev" />
        </button>
        <span>{name}</span>
        <button className="icon-btn" onClick={() => turn(1)} disabled={latest} aria-label="Next month">
          <NavIcon name="next" />
        </button>
      </div>
      <div className="dp-weekdays" aria-hidden>
        {WEEKDAYS.map((w, i) => (
          <span key={i}>{w}</span>
        ))}
      </div>
      <ol className="dp-days" aria-label={name}>
        {Array.from({ length: Math.ceil((lead + length) / 7) * 7 }, (_, at) => {
          const n = first + at - lead
          const dark = (at + Math.floor(at / 7)) % 2 ? 'dark' : ''
          if (at < lead || at >= lead + length) return <li key={at} className={dark} aria-hidden />
          const mark = marks[at - lead]
          return (
            <li key={at} className={dark}>
              <button
                className={`${n === day ? 'open' : ''} ${n === today ? 'now' : ''}`}
                onClick={(e) => {
                  closeWindow(e.currentTarget.closest('dialog'))
                  onPick(n)
                }}
                disabled={n > today || n < FIRST_DAILY}
                aria-current={n === day ? 'date' : undefined}
                aria-label={`${dayLabel(n, today)}${mark ? `: ${MARKS[mark]}` : ''}`}
              >
                <span>{at - lead + 1}</span>
                {mark && <Mark of={mark} />}
              </button>
            </li>
          )
        })}
      </ol>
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
