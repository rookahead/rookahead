// A rating's line on the profile: a smooth line through your games, ruled at round ratings. Another stretch of time, or
// another rating, and the line moves into its new shape.
import { useId, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { useMediaQuery } from '../hooks/useMediaQuery'
import type { RatingPoint } from '../lib/profile'
import { dated, linePoints, ruled, sampled } from '../lib/ratingLine'

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const W = 1000
const H = 200
/** Places along the line its height is kept at, so a line of five games can move into one of fifty. */
const STEPS = 360
const MOVE_MS = 520

const ease = (t: number) => 1 - (1 - t) ** 4
const path = (ys: number[]) => ys.map((y, i) => `${i ? 'L' : 'M'}${((i / (STEPS - 1)) * W).toFixed(1)} ${(y * H).toFixed(2)}`).join('')

export function RatingLine({ points }: { points: RatingPoint[] }) {
  const small = useMediaQuery('(max-width: 720px)')
  const [at, setAt] = useState<number | null>(null)
  const fill = useId()
  const { shown, rules, heights, dates } = useMemo(() => {
    const shown = linePoints(points)
    const ratings = shown.map((p) => p.rating)
    const rules = ruled(Math.min(...ratings), Math.max(...ratings))
    const top = rules[0]
    const range = top - rules[rules.length - 1]
    // 0 at the top of the graph, 1 at its foot.
    return { shown, rules, heights: sampled(ratings.map((r) => (top - r) / range), STEPS), dates: dated(shown, small ? 4 : 7) }
  }, [points, small])

  const line = useRef<SVGPathElement>(null)
  const area = useRef<SVGPathElement>(null)
  const dot = useRef<HTMLElement>(null)
  // Where the line is right now, so a change mid-way carries on from there.
  const now = useRef<number[] | null>(null)
  const moved = useRef(false)
  const draw = (ys: number[]) => {
    now.current = ys
    const d = path(ys)
    line.current?.setAttribute('d', d)
    area.current?.setAttribute('d', `${d}L${W} ${H}L0 ${H}Z`)
    if (dot.current) dot.current.style.top = `${ys[STEPS - 1] * 100}%`
  }
  useLayoutEffect(() => {
    const from = now.current
    if (!from || matchMedia('(prefers-reduced-motion: reduce)').matches) return draw(heights)
    if (from.every((y, i) => Math.abs(y - heights[i]) < 0.0005)) return draw(heights)
    const start = performance.now()
    let frame = requestAnimationFrame(function step(t) {
      const k = ease(Math.min(1, Math.max(0, (t - start) / MOVE_MS)))
      draw(k === 1 ? heights : heights.map((y, i) => from[i] + (y - from[i]) * k))
      if (k < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [heights])
  // The ratings and dates at its sides fade to the new ones, but are simply there the first time.
  const scale = `${rules.join()} ${dates.map((d) => d.label).join()}`
  const first = useRef(scale)
  if (first.current !== scale) moved.current = true

  const last = shown.length - 1
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    setAt(Math.max(0, Math.min(last, Math.round(((e.clientX - box.left) / box.width) * last))))
  }
  const near = at != null && at <= last ? shown[at] : null
  const left = near ? `${(at! / last) * 100}%` : '100%'
  const high = (r: number) => `${((rules[0] - r) / (rules[0] - rules[rules.length - 1])) * 100}%`
  return (
    <figure className="pf-line">
      <div className="pf-line-plot" onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}>
        <div key={rules.join()} className={moved.current ? 'fresh' : ''} aria-hidden>
          {rules.map((r) => (
            <span key={r} className="pf-line-rule" style={{ top: high(r) }}>
              <small>{r}</small>
            </span>
          ))}
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
          <defs>
            <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
              <stop className="pf-line-top" offset="0" />
              <stop className="pf-line-foot" offset="1" />
            </linearGradient>
          </defs>
          <path ref={area} fill={`url(#${fill})`} />
          <path ref={line} className="pf-line-ink" />
        </svg>
        {near && <span className="pf-line-guide" style={{ left }} />}
        <i ref={dot} className={`pf-line-dot ${near ? 'away' : ''}`} style={{ left: '100%' }} />
        {near && (
          <>
            <i className="pf-line-dot" style={{ left, top: high(near.rating) }} />
            <span className={`pf-line-tip ${at! > last / 2 ? 'left' : ''}`} style={{ left }}>
              <b>{near.rating}</b> {DAY.format(near.at)}
            </span>
          </>
        )}
      </div>
      <figcaption key={dates.map((d) => d.label).join()} className={moved.current ? 'fresh' : ''}>
        {dates.map((d) => (
          <span key={d.label} className={d.at === 0 ? 'first' : d.at > 0.94 ? 'last' : ''} style={{ left: `${d.at * 100}%` }}>
            {d.label}
          </span>
        ))}
      </figcaption>
    </figure>
  )
}
