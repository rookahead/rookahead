import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { Chess } from 'chess.js'
import { useRowEdges } from '../hooks/useRowEdges'
import type { Opening } from '../lib/courses'
import type { Color } from '../lib/evaluation'
import type { RatingLine } from '../lib/gameRecord'
import type { Phase } from '../lib/phases'
import type { Thing } from '../lib/feedThings'
import { navigate } from '../lib/router'
import type { BoardTheme } from '../lib/settings'
import { SPEED_LABEL, type Speed } from '../lib/speed'
import { changeWidget, GOALS, isGoal, keepOrder, keepRow, lastRow, leftToday, rowOf, targetOf, type GoalId, type HomeWidget, type RowFacts, type StudyCard, type WidgetId } from '../lib/widgets'
import { MomentIcon } from './FeedPost'
import { MiniBoard } from './MiniBoard'
import { RowHandle } from './RowHandle'
import { Skel } from './Skeleton'
import { SPEED_ICON } from './SpeedIcon'

// Home's row of cards (widgets.ts has the rules: which show, and in what order). Every card is the same size and
// shape, a picture, a name and a line; more than fit scroll sideways, with a handle under them. Done for today, a card
// steps back and waits at the row's end. Point at a goal or the rating and a pencil shows in its corner, for the
// goal's number or the rating's speed; on a phone, hold it.

/** How long a finger rests on a card to edit it, and how far it may stray meanwhile. */
const HOLD_MS = 450
const HOLD_PX = 8

const PHASE_LABEL: Record<Phase, string> = { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' }

export interface WidgetData {
  /** Done today, and this week's games not reviewed yet; the latest of them ended within the hour. */
  reviews: number
  toReview: number
  justPlayed: boolean
  /** Games played today at the speed of your time (playSpeed), and whether you've played here in the last 7 days. */
  played: number
  playedHere: boolean
  /** The speed of the clock you play online at: it names the play goal (Rapid goal). */
  playSpeed: Speed
  mistakesFixed: number
  /** Mistake puzzles waiting (null while they're found). */
  mistakesWaiting: number | null
  daily?: 'solved' | 'failed'
  /** Your rating in a speed, or your latest rated game's without one. */
  ratingFor: (speed?: Speed) => RatingLine | null
  /** The speeds you have a rating in, for the rating's pencil. */
  speeds: Speed[]
  /** Your weakest phase, null when there isn't enough to say, undefined while it's read. */
  weakest: { phase: Phase; accuracy: number } | null | undefined
  /** What you could post from the last 7 days, the newer first (at most two); null while it's looked for. */
  moments: Thing[] | null
  /** The opening you're part way through. */
  opening: { state: RowFacts['opening']; card: StudyCard | null }
}

interface Props {
  /** Home is the page on screen: the row is put in order as it opens, and keeps that order while you look. */
  active: boolean
  saved: HomeWidget[]
  onChange: (saved: HomeWidget[]) => void
  data: WidgetData
  theme: BoardTheme
  /** Opens the next game to review (or the box to bring games in). */
  onReview: () => void
  /** Opens what there is to post. */
  onMoments: () => void
}

/** One card's parts: its picture, name and line, where it goes, and what a screen reader says. */
interface Face {
  picture: ReactNode
  name: string
  /** The rating: its speed's icon, before where it stands, which sits right under the number. */
  speed?: Speed
  line: string
  go: () => void
  label: string
}

/** Letting go of a hold can count as a tap on whatever has opened under the finger: that one tap does nothing. */
function swallowTap() {
  const stop = (e: Event) => {
    e.preventDefault()
    e.stopPropagation()
  }
  const done = () => {
    removeEventListener('pointerup', done, true)
    removeEventListener('pointercancel', done, true)
    // The tap comes just after the finger lifts.
    setTimeout(() => removeEventListener('click', stop, true), 50)
  }
  addEventListener('click', stop, true)
  addEventListener('pointerup', done, true)
  addEventListener('pointercancel', done, true)
}

/** The cards in the order they were in when Home opened, as long as it's open; still settling, the order they'd be in now. */
function useOpenOrder(active: boolean, settled: boolean, next: WidgetId[]): WidgetId[] {
  const [held, setHeld] = useState({ active, settled, ids: next })
  const ids = active && held.active && held.settled ? keepOrder(held.ids, next) : next
  if (held.active !== active || held.settled !== settled || held.ids.join() !== ids.join()) setHeld({ active, settled, ids })
  return ids
}

export function HomeWidgets({ active, saved, onChange, data, theme, onReview, onMoments }: Props) {
  const [editing, setEditing] = useState<GoalId | 'rating' | null>(null)
  const [last] = useState(lastRow)
  const goal = (id: GoalId, count: number) => ({ count, target: targetOf(saved, id) })
  // The speed you picked, while you still play it; else the one you played last.
  const speed = saved.find((w) => w.id === 'rating')?.speed
  const picked = data.ratingFor(speed)
  const rating = picked?.lately ? picked : data.ratingFor()
  const facts: RowFacts = {
    dailyDone: !!data.daily,
    reviews: { ...goal('reviews', data.reviews), waiting: data.toReview, justPlayed: data.justPlayed },
    mistakes: { ...goal('mistakes', data.mistakesFixed), waiting: data.mistakesWaiting },
    played: { ...goal('played', data.played), here: data.playedHere },
    moments: data.moments && data.moments.length,
    rated: !!rating?.lately,
    opening: data.opening.state,
    phase: data.weakest === undefined ? null : !!data.weakest,
  }
  const cards = rowOf(facts, last)
  const settled = facts.moments != null && facts.phase != null && facts.mistakes.waiting != null
  const order = useOpenOrder(active, settled, cards.map((c) => c.id))
  const row = order.map((id) => cards.find((c) => c.id === id)!)
  const now = order.join()
  useEffect(() => keepRow(now.split(',') as WidgetId[]), [now])

  const list = useRef<HTMLUListElement>(null)
  const edges = useRowEdges(list, row.length)
  // Opened again, the row starts from its first card.
  useEffect(() => {
    if (active && list.current) list.current.scrollLeft = 0
  }, [active])

  // A finger: holding still on a card edits it (a mouse has the pencil); a swipe lets go of it.
  const hold = useRef<{ timer: number; x: number; y: number } | null>(null)
  const letGo = () => {
    if (hold.current) clearTimeout(hold.current.timer)
    hold.current = null
  }
  useEffect(() => letGo, [])
  const holding = (id: GoalId | 'rating') => ({
    onPointerDown: (e: ReactPointerEvent) => {
      letGo()
      if (e.pointerType !== 'touch' || !e.isPrimary) return
      const timer = window.setTimeout(() => {
        swallowTap()
        setEditing(id)
      }, HOLD_MS)
      hold.current = { timer, x: e.clientX, y: e.clientY }
    },
    onPointerMove: (e: ReactPointerEvent) => {
      if (hold.current && Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > HOLD_PX) letGo()
    },
    onPointerUp: letGo,
    onPointerCancel: letGo,
  })

  const faceOf = (id: WidgetId, done: boolean): Face => {
    const ring = (count: number, target: number): ReactNode => <CardRing count={Math.min(count, target)} of={target} done={done} />
    switch (id) {
      case 'daily':
        return {
          picture: <DailyIcon done={done} />,
          name: 'Daily puzzle',
          line: data.daily === 'solved' ? 'Solved' : data.daily === 'failed' ? 'Tried today' : leftToday(),
          go: () => navigate('/puzzles/daily'),
          label: `Daily puzzle: ${data.daily ?? 'not done yet'}`,
        }
      case 'reviews': {
        const { count, target } = facts.reviews
        return { picture: ring(count, target), name: 'Review goal', line: done && count < target ? 'All caught up' : 'Today', go: onReview, label: `Games reviewed today: ${count} of ${target}` }
      }
      case 'mistakes': {
        const { count, target, waiting } = facts.mistakes
        return { picture: ring(count, target), name: 'Mistakes fixed', line: waiting == null ? 'Today' : waiting ? `${waiting} waiting` : 'None left', go: () => navigate('/puzzles/mistakes'), label: `Mistakes fixed today: ${count} of ${target}` }
      }
      case 'played': {
        const { count, target } = facts.played
        const name = SPEED_LABEL[data.playSpeed]
        return { picture: ring(count, target), name: `${name} goal`, line: 'Today', go: () => navigate('/play'), label: `${name} games played today: ${count} of ${target}` }
      }
      case 'moments':
        return {
          picture: (
            <span className="moment-pile" aria-hidden>
              {data.moments?.map((m) => (
                <MomentIcon key={m.key} kind={m.kind} facts={m.facts} />
              ))}
            </span>
          ),
          name: 'Moments',
          line: data.moments ? `${data.moments.length} to share` : '',
          go: onMoments,
          label: 'Share your moments',
        }
      case 'rating': {
        const r = rating!
        const way = r.change === 0 ? 'flat' : r.change > 0 ? 'up' : 'down'
        const over = r.over === 'week' ? 'this week' : r.points.length > 1 ? `over your last ${r.points.length} games` : 'so far'
        return {
          picture: (
            <span className="day-number" aria-hidden>
              <svg className={way} viewBox="0 0 24 24">
                <path d={way === 'flat' ? 'M3 12h18M14 5l7 7-7 7' : way === 'up' ? 'M5 19 19 5M7 5h12v12' : 'M5 5l14 14M19 7v12H7'} />
              </svg>
              {Math.abs(r.change)}
            </span>
          ),
          name: String(r.now),
          speed: r.speed,
          line: r.over === 'week' ? 'Rating this week' : r.points.length > 1 ? `Last ${r.points.length} games` : 'Your rating',
          go: () => navigate('/profile/stats'),
          label: `${SPEED_LABEL[r.speed]} rating ${r.now}, ${r.change < 0 ? 'down' : 'up'} ${Math.abs(r.change)} ${over}`,
        }
      }
      case 'opening': {
        const card = data.opening.card
        return {
          picture: <OpeningPicture opening={card?.opening} theme={theme} />,
          name: card?.opening.name ?? 'Openings',
          line: card ? `${card.known} of ${card.opening.lines} lines` : 'Learn your first',
          go: () => navigate(card ? `/openings/${card.opening.id}` : '/openings'),
          label: card ? `${card.opening.name}: ${card.known} of ${card.opening.lines} lines known` : 'Learn your first opening',
        }
      }
      case 'phase':
        return {
          picture: (
            <span className="day-number" aria-hidden>
              {data.weakest?.accuracy.toFixed(1)}
            </span>
          ),
          name: data.weakest ? PHASE_LABEL[data.weakest.phase] : '',
          line: 'Weakest phase',
          go: () => navigate('/profile/stats'),
          label: data.weakest ? `Weakest phase: ${PHASE_LABEL[data.weakest.phase]}, ${data.weakest.accuracy.toFixed(1)}` : 'Weakest phase',
        }
    }
  }

  return (
    <section className="day" aria-label="Today and your numbers">
      <ul ref={list} className={`day-row ${edges.className}`}>
        {row.map(({ id, done }) => {
          const face = faceOf(id, done)
          const settable = isGoal(id) || id === 'rating' ? id : null
          return (
            <li
              key={id}
              className={`day-card ${done ? 'done' : ''} ${id === 'rating' ? 'rating' : ''}`}
              {...(settable && holding(settable))}
              // A held finger's own menu: the dialog opens instead.
              onContextMenu={(e) => matchMedia('(hover: none)').matches && e.preventDefault()}
            >
              <button type="button" className="widget-hit" onClick={face.go} aria-label={face.label} />
              <span className="day-picture">{face.picture}</span>
              <strong>
                {face.speed && (
                  <svg className="day-speed" viewBox="0 0 24 24" aria-hidden>
                    <path d={SPEED_ICON[face.speed]} />
                  </svg>
                )}
                {face.name}
              </strong>
              <small>{face.line}</small>
              {settable && (
                <button type="button" className="widget-pencil" onClick={() => setEditing(settable)} aria-haspopup="dialog" aria-label={settable === 'rating' ? 'Change the rating shown' : `Change your ${face.name.toLowerCase()} number`} title="Edit">
                  <svg viewBox="0 0 24 24" aria-hidden>
                    <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />
                  </svg>
                </button>
              )}
            </li>
          )
        })}
      </ul>
      <RowHandle target={list} />
      {editing && <WidgetDialog id={editing} saved={saved} speeds={data.speeds} ratingFor={data.ratingFor} onChange={(change) => onChange(changeWidget(saved, editing, change))} onClose={() => setEditing(null)} />}
    </section>
  )
}

/** An opening's own corner of the board: the squares round the move that makes it. */
function OpeningPicture({ opening, theme }: { opening?: Opening; theme: BoardTheme }) {
  const { moves, side } = opening ?? { moves: 'e4 c6 d4 d5', side: 'black' as Color }
  const { fen, at } = useMemo(() => {
    const chess = new Chess()
    for (const san of moves.split(' ')) chess.move(san)
    const to = chess.history({ verbose: true }).at(-1)!.to
    const file = to.charCodeAt(0) - 97
    const rank = Number(to[1]) - 1
    // Three squares by three, the move in the middle where there's room.
    const inside = (n: number) => Math.min(5, Math.max(0, n - 1))
    return { fen: chess.fen(), at: side === 'white' ? { x: inside(file), y: inside(7 - rank) } : { x: inside(7 - file), y: inside(rank) } }
  }, [moves, side])
  return (
    <span className="day-opening" aria-hidden style={{ '--x': at.x, '--y': at.y } as CSSProperties}>
      <MiniBoard fen={fen} orientation={side} theme={theme} label="" />
    </span>
  )
}

interface DialogProps {
  id: GoalId | 'rating'
  saved: HomeWidget[]
  speeds: Speed[]
  ratingFor: (speed?: Speed) => RatingLine | null
  onChange: (change: Omit<HomeWidget, 'id'>) => void
  onClose: () => void
}

/** What a goal counts, for its picker: "3 games". */
const GOAL_UNIT: Record<GoalId, [string, string]> = {
  reviews: ['review', 'reviews'],
  mistakes: ['mistake', 'mistakes'],
  played: ['game', 'games'],
}

/**
 * A card's pencil opens this: a goal's own number for today (− n +, any from its range, shown on the card at once), or
 * the speeds the rating can follow as rows (picking one sets it and closes). A click outside, Escape or × closes it.
 */
function WidgetDialog({ id, saved, speeds, ratingFor, onChange, onClose }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  const close = () => dialog.current?.close()
  const title = id === 'rating' ? 'Change your rating' : 'Change your daily goal'
  const target = id === 'rating' ? 0 : targetOf(saved, id)
  const following = saved.find((w) => w.id === 'rating')?.speed
  // The speed it follows now stays listed even after its last rated game has gone.
  const choices = [...new Set([...speeds, ...(following ? [following] : [])])]
  return (
    <dialog ref={dialog} className="dialog widget-dialog" aria-label={title} onClose={() => setTimeout(onClose, 160)} onClick={(e) => e.target === dialog.current && close()}>
      <div className="dialog-inner">
        <header className="widget-dialog-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={close} aria-label="Close">
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </header>
        <div className="widget-dialog-body">
          {id !== 'rating' ? (
            <div className="widget-picker" role="group" aria-label="Goal for today">
              <button type="button" onClick={() => onChange({ target: target - 1 })} disabled={target <= GOALS[id].min} aria-label="Lower the goal">
                <svg viewBox="0 0 24 24" aria-hidden>
                  <path d="M6 12h12" />
                </svg>
              </button>
              <span aria-live="polite">
                <b>{target}</b> {GOAL_UNIT[id][target === 1 ? 0 : 1]} a day
              </span>
              <button type="button" onClick={() => onChange({ target: target + 1 })} disabled={target >= GOALS[id].max} aria-label="Raise the goal">
                <svg viewBox="0 0 24 24" aria-hidden>
                  <path d="M6 12h12M12 6v12" />
                </svg>
              </button>
            </div>
          ) : (
            <div className="widget-choices" role="radiogroup" aria-label="Rating to show">
              {[undefined, ...choices].map((s) => {
                const line = ratingFor(s)
                return (
                  <button
                    key={s ?? 'latest'}
                    type="button"
                    role="radio"
                    aria-checked={following === s}
                    className={`widget-choice ${following === s ? 'on' : ''}`}
                    onClick={() => {
                      onChange({ speed: s })
                      close()
                    }}
                  >
                    {s && (
                      <svg viewBox="0 0 24 24" aria-hidden>
                        <path d={SPEED_ICON[s]} />
                      </svg>
                    )}
                    <span>{s ? SPEED_LABEL[s] : 'Latest game'}</span>
                    <small>{s ? line?.now : line ? SPEED_LABEL[line.speed] : ''}</small>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </dialog>
  )
}

/** The row on its way: as many cards as last time, the shape of the real ones. */
export function HomeWidgetsSkeleton() {
  const [count] = useState(() => lastRow().length || 5)
  return (
    <section className="day skel-group" aria-busy aria-label="Loading your cards">
      <ul className={`day-row ${count > 5 ? 'more-right' : ''}`}>
        {Array.from({ length: count }, (_, i) => (
          <li key={i} className="day-card">
            <span className="day-picture">
              <Skel w="60px" h="60px" className="skel-round" />
            </span>
            <strong className="skel-line">
              <Skel w={`${74 - (i % 2) * 16}%`} h="13px" />
            </strong>
            <small className="skel-line">
              <Skel w={`${56 - (i % 3) * 8}%`} h="11px" />
            </small>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** A goal's ring on its card: the count, a thin arc as far as it has got with a dot at its head; done, a full ring and a tick. */
function CardRing({ count, of, done }: { count: number; of: number; done: boolean }) {
  const r = 29
  const c = 2 * Math.PI * r
  const turn = (count / of) * 2 * Math.PI - Math.PI / 2
  if (done)
    return (
      <svg className="day-ring done" viewBox="0 0 64 64" aria-hidden>
        <circle cx="32" cy="32" r="27.5" className="arc" />
        <path d="M21 33l8 8 15-17" />
      </svg>
    )
  return (
    <svg className="day-ring" viewBox="0 0 64 64" aria-hidden>
      <circle cx="32" cy="32" r={r} className="track" />
      {count > 0 && <circle cx="32" cy="32" r={r} className="arc" strokeDasharray={`${(count / of) * c} ${c}`} transform="rotate(-90 32 32)" />}
      <circle cx={32 + r * Math.cos(turn)} cy={32 + r * Math.sin(turn)} r="3.6" className="head" />
      <text x="32" y="37.6">{`${count}/${of}`}</text>
    </svg>
  )
}

/**
 * The daily puzzle's own mark: a calendar page shaped like a puzzle piece (a knob on its side, a gap at its foot)
 * with today's date cut out of it, ticked once it's done.
 */
export function DailyIcon({ done }: { done: boolean }) {
  const mask = useId()
  return (
    <span className={`goal-icon daily ${done ? 'done' : ''}`} aria-hidden>
      <svg viewBox="0 0 24 24">
        <defs>
          <mask id={mask}>
            <rect width="24" height="24" fill="#fff" />
            <rect x="2" y="8.4" width="18" height="1.3" fill="#000" />
            <circle cx="10.8" cy="21.8" r="2.6" fill="#000" />
            <text className="daily-date" x="10.8" y="17.6" textAnchor="middle" fill="#000">
              {new Date().getDate()}
            </text>
          </mask>
        </defs>
        <rect x="2" y="4.5" width="17.6" height="17" rx="3.2" mask={`url(#${mask})`} />
        <circle cx="20.6" cy="14.6" r="2.7" />
        <rect x="6.4" y="2.4" width="2.3" height="4.6" rx="1.15" />
        <rect x="13.9" y="2.4" width="2.3" height="4.6" rx="1.15" />
      </svg>
      {done && <GoalTick />}
    </span>
  )
}

/** A met goal's tick, on its picture's corner. */
function GoalTick() {
  return (
    <i className="goal-check">
      <svg viewBox="0 0 24 24">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    </i>
  )
}

/** A goal's ring: the count inside (or `text`), the arc as far as it has got with a dot at its head, green once it's met. */
export function GoalRing({ count, of, done, text }: { count: number; of: number; done: boolean; text?: string }) {
  const r = 26
  const c = 2 * Math.PI * r
  const turn = (count / of) * 2 * Math.PI - Math.PI / 2
  return (
    <svg className={`step-ring ${done ? 'done' : ''}`} viewBox="0 0 64 64" aria-hidden>
      <circle cx="32" cy="32" r={r} className="track" />
      {count > 0 && <circle cx="32" cy="32" r={r} className="arc" strokeDasharray={`${(count / of) * c} ${c}`} transform="rotate(-90 32 32)" />}
      {!done && <circle cx={32 + r * Math.cos(turn)} cy={32 + r * Math.sin(turn)} r="4" className="head" />}
      <text x="32" y="37.5">{text ?? `${count}/${of}`}</text>
    </svg>
  )
}
