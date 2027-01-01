// Rated puzzles' parts beside and under the board: your rating and run, and your last twenty as rating changes.
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { FactIcon, Flame, PuzzleIcon } from '../../components/PuzzleIcons'
import { Wheels } from '../../components/Wheels'
import { XpChip } from '../../components/Xp'
import { RECENT_RESULTS, type PuzzleProgress } from '../../lib/puzzleStore'

const num = (n: number) => n.toLocaleString('en-US')
const signed = (n: number) => (n >= 0 ? `+${n}` : `−${-n}`)

const TICK = 'M5 12.5l4.5 4.5L19 7.5'
const CROSS = 'M6.5 6.5l11 11M17.5 6.5l-11 11'

const Mark = ({ d }: { d: string }) => (
  <svg className="rp-mark" viewBox="0 0 24 24" aria-hidden>
    <path d={d} />
  </svg>
)

/** A number of the puzzle's own: its icon, its name and what it was. */
export type Fact = ['theme' | 'difficulty' | 'clock' | 'best' | 'result', string, string]

const COUNT_MS = 500

/** For the element showing `value`: as `held` ends, it counts up from the value shown until then. */
function useCountUp(value: number, held: boolean) {
  const el = useRef<HTMLElement>(null)
  const before = useRef({ value, held })
  useLayoutEffect(() => {
    const from = before.current
    before.current = { value, held }
    const node = el.current
    if (!node) return
    node.textContent = num(value)
    if (!from.held || held || from.value === value) return
    const start = performance.now()
    let frame = 0
    const tick = () => {
      const t = Math.min(1, (performance.now() - start) / COUNT_MS)
      node.textContent = num(Math.round(from.value + (value - from.value) * (1 - (1 - t) ** 3)))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [value, held])
  return el
}

/**
 * Your rating with the last change and the run you're on. `held`: the points just earned are still on the board, so it
 * shows how things stood before them; as they land (on the change, `data-points`) your rating counts up. Your XP and
 * the run at the row's end.
 */
export function RatedScore({ progress, delta, held = false }: { progress: PuzzleProgress; delta?: number; held?: boolean }) {
  const rating = progress.rating - (held ? (delta ?? 0) : 0)
  const streak = progress.streak - (held ? 1 : 0)
  const number = useCountUp(rating, held)
  return (
    <section className="rp-score rated" aria-label="Your rating">
      <div className="rp-score-top">
        <span className="rp-label">Rating</span>
        <strong ref={number} className="puzzle-num">
          {num(rating)}
        </strong>
        {delta != null && (
          <span key={`${progress.played}${held}`} className={`rp-delta ${delta >= 0 ? 'up' : 'down'} ${held ? 'waiting' : ''}`} data-points>
            {signed(delta)}
          </span>
        )}
        <XpChip held={held} />
        {/* As Home's streak: the green flame and the number (grey at none), which rolls as it changes. */}
        <span className={`rp-run home-streak-count ${streak ? 'lit' : ''}`} role="img" title="Rated puzzles solved in a row" aria-label={`${streak} solved in a row`}>
          <Flame size={26} lit={streak > 0} />
          <Wheels value={streak} />
        </span>
      </div>
    </section>
  )
}

/** The puzzle's own numbers, once it's over. */
export const PuzzleFacts = ({ facts, solid = false }: { facts: Fact[]; /** Rated's own icons. */ solid?: boolean }) => (
  <dl className="rp-facts">
    {facts.map(([icon, what, value]) => (
      <div key={what}>
        <dt>
          {solid && icon !== 'best' && icon !== 'result' ? <FactIcon name={icon} /> : <PuzzleIcon name={icon} />}
          {what}
        </dt>
        <dd title={value} className={value === 'Solved' ? 'good' : value === 'Missed' ? 'bad' : undefined}>
          {value}
        </dd>
      </div>
    ))}
  </dl>
)

export interface Pill {
  key: string
  won: boolean
  what: ReactNode
  title: string
  open?: boolean
  onClick?: () => void
}

/**
 * Results in pills, oldest first, in the board's blue for a solve and red for a miss; the one on the board waits at the
 * end as an empty pill (`playing`), and with a past one open it goes back to it (`onBack`). Beside the board it's two rows, the last sixteen.
 * On a phone it's one row, which scrolls sideways (a wheel does it too) and fades where there's more; the one on the
 * board is kept in view.
 */
export function ResultRow({ pills, playing, label, more, onMore, onBack, back = 'Back to your puzzle' }: { pills: Pill[]; playing: boolean; label: string; /** How many more there are than show; pressing it opens them all. */ more?: number; onMore?: () => void; onBack?: () => void; back?: string }) {
  const row = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const el = row.current
    if (!el) return
    const edges = () => {
      el.classList.toggle('more-left', el.scrollLeft > 1)
      el.classList.toggle('more-right', el.scrollLeft < el.scrollWidth - el.clientWidth - 1)
    }
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || el.scrollWidth <= el.clientWidth) return
      e.preventDefault()
      // A wheel that counts in lines, not pixels.
      el.scrollLeft += e.deltaMode ? e.deltaY * 30 : e.deltaY
    }
    const size = new ResizeObserver(edges)
    size.observe(el)
    el.addEventListener('scroll', edges, { passive: true })
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      size.disconnect()
      el.removeEventListener('scroll', edges)
      el.removeEventListener('wheel', wheel)
    }
  }, [])
  // At the newest, or at the past one on the board where it's out of view.
  const open = pills.findIndex((p) => p.open)
  const newestKey = `${pills.length}:${pills.at(-1)?.key}:${playing}`
  useLayoutEffect(() => {
    const el = row.current
    if (!el) return
    const at = open >= 0 ? el.querySelector<HTMLElement>('li.open') : null
    if (!at) el.scrollLeft = el.scrollWidth
    else {
      const box = el.getBoundingClientRect()
      const pill = at.getBoundingClientRect()
      if (pill.left < box.left + 30 || pill.right > box.right - 30) el.scrollLeft += pill.left - box.left - (box.width - pill.width) / 2
    }
  }, [newestKey, open])
  return (
    <ol ref={row} className={`rp-recent rp-row ${more ? 'has-more' : ''}`} aria-label={label}>
      {more ? (
        <li className="more">
          <button onClick={onMore} aria-label={`${more} more. See them all`} title="See them all">
            +{num(more)}
          </button>
        </li>
      ) : null}
      {pills.map((p) => (
        <li key={p.key} className={`${p.won ? 'won' : 'lost'} ${p.open ? 'open' : ''}`}>
          {p.onClick ? (
            <button onClick={p.onClick} title={p.title} aria-current={p.open || undefined}>
              {p.what}
            </button>
          ) : (
            <span title={p.title}>{p.what}</span>
          )}
        </li>
      ))}
      {playing && (
        <li className="now" aria-label={onBack ? undefined : 'This puzzle'}>
          {onBack && <button onClick={onBack} aria-label={back} title={back} />}
        </li>
      )}
    </ol>
  )
}

/**
 * Your last twenty rated puzzles: how far each moved your rating (a tick or a cross when Rated was off). A pill opens its
 * puzzle again on the board (`onOpen`), to play without counting; `open` is the one on the board. Meanwhile the puzzle
 * you hadn't finished waits (`onBack`).
 */
export function RecentResults({ recent, playing, open, onOpen, onBack }: { recent: PuzzleProgress['recent']; playing: boolean; open?: string | null; onOpen?: (line: string) => void; onBack?: () => void }) {
  const pills = recent.slice(-(playing ? RECENT_RESULTS - 1 : RECENT_RESULTS)).map((r, i): Pill => {
    const line = r.line
    const title = `${r.won ? 'Solved' : 'Missed'}${r.delta != null ? ` · ${signed(r.delta)}` : ''}`
    return {
      key: `${r.id}-${i}`,
      won: r.won,
      what: r.delta != null ? signed(r.delta) : <Mark d={r.won ? TICK : CROSS} />,
      title: line && onOpen ? `${title} · Play it again` : title,
      open: Boolean(line && line === open),
      onClick: line && onOpen ? () => onOpen(line) : undefined,
    }
  })
  return <ResultRow pills={pills} playing={playing} label="Your last puzzles" onBack={onBack} />
}
