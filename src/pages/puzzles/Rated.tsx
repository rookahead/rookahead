// Rated puzzles' parts beside and under the board: your rating and run, and your last twenty as rating changes.
import { useLayoutEffect, useRef } from 'react'
import { Flame } from '../../components/PuzzleIcons'
import { XpStrip } from '../../components/Xp'
import type { Color } from '../../lib/evaluation'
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
 * shows how things stood before them; as they land (on the change, `data-points`) your rating counts up. While you
 * solve, whose move it is (`toMove`) at the row's end; once it's over, the puzzle's own numbers (`facts`). Your XP between.
 */
export function RatedScore({ progress, delta, held = false, toMove, facts }: { progress: PuzzleProgress; delta?: number; held?: boolean; toMove?: Color; facts?: [string, string][] }) {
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
        {/* As Home's streak: the green flame and the number (grey at none). */}
        <span className={`rp-run home-streak-count ${streak ? 'lit' : ''} ${toMove ? 'near' : ''}`} role="img" title="Rated puzzles solved in a row" aria-label={`${streak} solved in a row`}>
          <Flame size={26} lit={streak > 0} />
          <b>{streak}</b>
        </span>
        {toMove && (
          <span className={`rp-mover ${toMove}`}>
            <i aria-hidden />
            {toMove === 'white' ? 'White' : 'Black'} to move
          </span>
        )}
      </div>
      <XpStrip />
      {facts && (
        <dl className="rp-facts">
          {facts.map(([what, value]) => (
            <div key={what}>
              <dt>{what}</dt>
              <dd title={value}>{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}

/**
 * Your last twenty rated puzzles, oldest first: how far each moved your rating, in the board's blue for a solve and
 * red for a miss (a tick or a cross when Rated was off). The one on the board waits at the end as an empty pill. A
 * pill opens its puzzle again on the board (`onOpen`), to play without counting; `open` is the one on the board.
 * Meanwhile the puzzle you hadn't finished waits, and its empty pill goes back to it (`onBack`).
 */
export function RecentResults({ recent, playing, open, onOpen, onBack }: { recent: PuzzleProgress['recent']; playing: boolean; open?: string | null; onOpen?: (line: string) => void; onBack?: () => void }) {
  const shown = recent.slice(-(playing ? RECENT_RESULTS - 1 : RECENT_RESULTS))
  return (
    <ol className="rp-recent" aria-label="Your last twenty">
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
