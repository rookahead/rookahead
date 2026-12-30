// A number on a combination lock's wheels: a digit that changes rolls to the new one, past those between.
import { useState, type CSSProperties } from 'react'

const next = (d: string, by: number) => String((Number(d) + by + 10) % 10)

/** One wheel's digits from top to bottom, and which of them it rolls from and to. One more past the end shows as it settles. */
export function wheel(from: string, to: string, up: boolean): { digits: string[]; start: number; end: number } {
  if (from === to) return { digits: [to], start: 0, end: 0 }
  const by = up ? 1 : -1
  const path = [from]
  // (A place that wasn't there before has one step, from nothing.)
  if (from === ' ') path.push(to)
  else while (path[path.length - 1] !== to) path.push(next(path[path.length - 1], by))
  path.push(next(to, by))
  const last = path.length - 1
  return up ? { digits: path, start: 0, end: last - 1 } : { digits: path.reverse(), start: last, end: 1 }
}

export function Wheels({ value }: { value: number }) {
  const [roll, setRoll] = useState({ n: 0, from: value, to: value })
  if (roll.to !== value) setRoll({ n: roll.n + 1, from: roll.to, to: value })
  const to = String(roll.to)
  const from = String(roll.from).padStart(to.length, ' ').slice(-to.length)
  return (
    <b className="wheels">
      {[...to].map((digit, i) => {
        const { digits, start, end } = wheel(from[i], digit, roll.to > roll.from)
        const steps = Math.abs(end - start)
        return (
          <span key={`${roll.n}-${i}`}>
            <i className={steps ? 'rolls' : ''} style={{ '--from': start, '--to': end, '--ms': `${Math.min(1100, 640 + 60 * steps)}ms` } as CSSProperties}>
              {digits.map((d, at) => (
                <span key={at}>{d}</span>
              ))}
            </i>
          </span>
        )
      })}
    </b>
  )
}
