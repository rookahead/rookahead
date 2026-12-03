// A rating over time as one line, with the point under the pointer marked: the profile's ratings, the puzzle dashboard.
import { useState, type PointerEvent } from 'react'
import type { RatingPoint } from '../lib/profile'

const SHORT_DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
const day = (ms: number) => SHORT_DATE.format(ms)

const GRAPH_W = 600
const GRAPH_H = 150

/** Your rating after each game as one line, with the game under the pointer marked. */
export function RatingGraph({ points }: { points: RatingPoint[] }) {
  const [at, setAt] = useState<number | null>(null)
  const ratings = points.map((p) => p.rating)
  const hi = Math.max(...ratings)
  const lo = Math.min(...ratings)
  // A flat line sits in the middle; otherwise the range fills the height with a little room above and below.
  const span = hi - lo || 20
  const top = hi + span * 0.12
  const bottom = lo - span * 0.12
  const x = (i: number) => (i / (points.length - 1)) * GRAPH_W
  const y = (r: number) => ((top - r) / (top - bottom)) * GRAPH_H
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.rating).toFixed(1)}`).join('')
  const area = `${line}L${GRAPH_W} ${GRAPH_H}L0 ${GRAPH_H}Z`
  const grid = [hi, Math.round((hi + lo) / 2), lo].filter((v, i, a) => a.indexOf(v) === i)
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    setAt(Math.round(((e.clientX - box.left) / box.width) * (points.length - 1)))
  }
  const point = at != null ? points[Math.max(0, Math.min(points.length - 1, at))] : null
  const i = point ? points.indexOf(point) : 0
  return (
    <figure className="rating-graph">
      <div className="rating-graph-plot" onPointerMove={move} onPointerLeave={() => setAt(null)}>
        {grid.map((v) => (
          <span key={v} className="rating-graph-grid" style={{ top: `${(y(v) / GRAPH_H) * 100}%` }}>
            <small>{v}</small>
          </span>
        ))}
        <svg viewBox={`0 0 ${GRAPH_W} ${GRAPH_H}`} preserveAspectRatio="none" aria-hidden>
          <path className="rating-graph-area" d={area} />
          <path className="rating-graph-line" d={line} />
        </svg>
        {point && (
          <>
            <i className="rating-graph-dot" style={{ left: `${(x(i) / GRAPH_W) * 100}%`, top: `${(y(point.rating) / GRAPH_H) * 100}%` }} />
            <span className={`rating-graph-tip ${i > points.length / 2 ? 'left' : ''}`} style={{ left: `${(x(i) / GRAPH_W) * 100}%` }}>
              <b>{point.rating}</b> {day(point.at)}
            </span>
          </>
        )}
      </div>
      {/* All on one day, the dates would say it twice. */}
      {day(points[0].at) !== day(points[points.length - 1].at) && (
        <figcaption className="rating-graph-dates">
          <span>{day(points[0].at)}</span>
          <span>{day(points[points.length - 1].at)}</span>
        </figcaption>
      )}
    </figure>
  )
}
