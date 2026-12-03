// Rated puzzles' parts beside and under the board: your rating, run and XP, and your last twenty as rating changes.
import { useLayoutEffect, useRef } from 'react'
import { Flame } from '../../components/PuzzleIcons'
import { chapterAt } from '../../lib/puzzlePath'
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
 * Your rating with the last change and the run you're on; under it your XP: what this puzzle earned once it's over,
 * the bar of your chapter in the dashboard's green with where you are and the chapter's total, and the chapter's
 * number on a flag. `held`: the points just earned are still on the board, so it shows how things stood before them;
 * as they land (on the change, `data-points`) your rating counts up.
 */
export function RatedScore({ progress, delta, gain, held = false }: { progress: PuzzleProgress; delta?: number; gain?: number; held?: boolean }) {
  const { index, into, need } = chapterAt(progress.xp - (held ? (gain ?? 0) : 0))
  const rating = progress.rating - (held ? (delta ?? 0) : 0)
  const streak = progress.streak - (held ? 1 : 0)
  const number = useCountUp(rating, held)
  const chapter = `Chapter ${index + 1}`
  return (
    <section className="rp-score" aria-label="Your rating">
      <div className="rp-score-top">
        <strong ref={number} className="puzzle-num">
          {num(rating)}
        </strong>
        {delta != null && (
          <span key={`${progress.played}${held}`} className={`rp-delta ${delta >= 0 ? 'up' : 'down'} ${held ? 'waiting' : ''}`} data-points>
            {signed(delta)}
          </span>
        )}
        {/* As Home's streak: the green flame and the number (grey at none). */}
        <span className={`rp-run home-streak-count ${streak ? 'lit' : ''}`} role="img" title="Rated puzzles solved in a row" aria-label={`${streak} solved in a row`}>
          <Flame size={26} lit={streak > 0} />
          <b>{streak}</b>
        </span>
      </div>
      <div className="rp-xp">
        <div className="rp-xp-main">
          <div className="rp-xp-head">
            XP
            {gain != null && (
              <span key={`${progress.played}${held}`} className={`rp-gain ${held ? 'waiting' : ''}`}>
                +{gain}
              </span>
            )}
          </div>
          <div className="rp-bar" role="progressbar" aria-label={`${chapter}: XP`} aria-valuemin={0} aria-valuemax={need} aria-valuenow={into}>
            {/* Keyed by the chapter: a new one starts its bar afresh rather than running it backwards. */}
            <span key={index} style={{ width: `${(into / need) * 100}%` }} />
          </div>
          <div className="rp-xp-nums">
            <span className="rp-xp-now">{into}</span>
            <span>{need}</span>
          </div>
        </div>
        <span className="rp-flag" title={chapter} aria-label={chapter}>
          {index + 1}
        </span>
      </div>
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
  // In one row on a phone it scrolls sideways: kept at the newest end as results come.
  const list = useRef<HTMLOListElement>(null)
  const last = shown.at(-1)?.id
  useLayoutEffect(() => {
    const el = list.current
    if (el) el.scrollLeft = el.scrollWidth
  }, [last, playing])
  return (
    <ol ref={list} className="rp-recent" aria-label="Your last twenty">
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
