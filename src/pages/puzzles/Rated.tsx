// Rated puzzles' parts beside and under the board: your rating and run, and your last twenty as rating changes.
import { useEffect, useLayoutEffect, useRef } from 'react'
import { Flame, PuzzleIcon } from '../../components/PuzzleIcons'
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
export type Fact = ['theme' | 'difficulty' | 'clock', string, string]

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
export const PuzzleFacts = ({ facts }: { facts: Fact[] }) => (
  <dl className="rp-facts">
    {facts.map(([icon, what, value]) => (
      <div key={what}>
        <dt>
          <PuzzleIcon name={icon} />
          {what}
        </dt>
        <dd title={value}>{value}</dd>
      </div>
    ))}
  </dl>
)

/**
 * Your last twenty rated puzzles, oldest first: how far each moved your rating, in the board's blue for a solve and
 * red for a miss (a tick or a cross when Rated was off). The one on the board waits at the end as an empty pill. A
 * pill opens its puzzle again on the board (`onOpen`), to play without counting; `open` is the one on the board.
 * Meanwhile the puzzle you hadn't finished waits, and its empty pill goes back to it (`onBack`). Beside the board it's two
 * rows, the last sixteen. On a phone it's one row, which scrolls sideways (a wheel does it too) and fades where there's
 * more; the one on the board is kept in view.
 */
export function RecentResults({ recent, playing, open, onOpen, onBack }: { recent: PuzzleProgress['recent']; playing: boolean; open?: string | null; onOpen?: (line: string) => void; onBack?: () => void }) {
  const shown = recent.slice(-(playing ? RECENT_RESULTS - 1 : RECENT_RESULTS))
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
  const newest = shown.at(-1)
  const newestKey = `${shown.length}:${newest?.id}:${playing}`
  useLayoutEffect(() => {
    const el = row.current
    if (!el) return
    const at = open ? el.querySelector<HTMLElement>('li.open') : null
    if (!at) el.scrollLeft = el.scrollWidth
    else {
      const box = el.getBoundingClientRect()
      const pill = at.getBoundingClientRect()
      if (pill.left < box.left + 30 || pill.right > box.right - 30) el.scrollLeft += pill.left - box.left - (box.width - pill.width) / 2
    }
  }, [newestKey, open])
  return (
    <ol ref={row} className="rp-recent rp-row" aria-label="Your last puzzles">
      {shown.map((r, i) => {
        const what = r.delta != null ? signed(r.delta) : <Mark d={r.won ? TICK : CROSS} />
        const title = `${r.won ? 'Solved' : 'Missed'}${r.delta != null ? ` · ${signed(r.delta)}` : ''}`
        const line = r.line
        return (
          <li key={`${r.id}-${i}`} className={`${r.won ? 'won' : 'lost'} ${line && line === open ? 'open' : ''}`}>
            {line && onOpen ? (
              <button onClick={() => onOpen(line)} title={`${title} · Play it again`} aria-current={line === open || undefined}>
                {what}
              </button>
            ) : (
              <span title={title}>{what}</span>
            )}
          </li>
        )
      })}
      {playing && (
        <li className="now" aria-label={onBack ? undefined : 'This puzzle'}>
          {onBack && <button onClick={onBack} aria-label="Back to your puzzle" title="Back to your puzzle" />}
        </li>
      )}
    </ol>
  )
}
