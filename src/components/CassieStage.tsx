import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { COACH_BLINK_MS, blinkGap } from './RookCoach'

// Cassie at her eight levels: the same rook and the same two eyes, growing up. At level 1 she is a small soft block
// with bumps for battlements and big shining eyes; she grows taller, her battlements sharpen, her colour deepens to
// the brand's blue, and her face grows serious: plain eyes, then brows, then brows tipped in over lowered lids. Every
// level draws the same outline, so one reshapes smoothly into the next. On a 120 grid; her foot is at y 112.

const R = (n: number) => Math.round(n * 10) / 10
const P = (x: number, y: number) => `${R(x)} ${R(y)}`
const STEPS = 8

/** Her outline at a level (0 to 7), and where her eyes sit on it. */
function body(s: number) {
  const t = s / (STEPS - 1)
  const W = 74 + 12 * Math.min(1, t * 1.6)
  const x0 = 60 - W / 2
  const x1 = 60 + W / 2
  const bottom = 112
  const top = bottom - (58 + 40 * t)
  // How deep the gaps between the battlements go, how round their tops are, and how round her foot is.
  const gd = [2.5, 4.5, 7, 9, 11, 12, 13, 14][s]
  const rm = [9, 7.5, 6, 5, 4.5, 4, 3.5, 3][s]
  const rb = [30, 22, 14, 9, 7, 6, 6, 6][s]
  const mw = (W - 20) / 3
  const gap = 10
  const mid = W - 2 * gap - 2 * mw
  const xs = [x0, x0 + mw, x0 + mw + gap, x0 + mw + gap + mid, x0 + mw + 2 * gap + mid, x1]
  const rr = Math.min(rm, gd)
  const d =
    `M${P(x0, bottom - rb)}V${R(top + rm)}Q${P(x0, top)} ${P(x0 + rm, top)}H${R(xs[1] - rr)}Q${P(xs[1], top)} ${P(xs[1], top + rr)}` +
    `V${R(top + gd)}H${R(xs[2])}V${R(top + rr)}Q${P(xs[2], top)} ${P(xs[2] + rr, top)}H${R(xs[3] - rr)}Q${P(xs[3], top)} ${P(xs[3], top + rr)}` +
    `V${R(top + gd)}H${R(xs[4])}V${R(top + rr)}Q${P(xs[4], top)} ${P(xs[4] + rr, top)}H${R(x1 - rm)}Q${P(x1, top)} ${P(x1, top + rm)}` +
    `V${R(bottom - rb)}Q${P(x1, bottom)} ${P(x1 - rb, bottom)}H${R(x0 + rb)}Q${P(x0, bottom)} ${P(x0, bottom - rb)}Z`
  return { d, top, eyeY: top + gd + 22 + 14 * t }
}

const EYES = [45, 75]

/** Her face at a level: big round eyes with a shine, plain ovals, flat brows, arched brows, then brows tipped in. */
function Face({ s, y, happy }: { s: number; y: number; happy: boolean }) {
  const rx = [7.5, 7, 6.5, 6, 6, 6, 6, 6][s]
  const ry = [8.5, 8.5, 8.5, 8.5, 8.5, 8.5, 8, 7][s]
  // Lids: her own colour across the top of each eye, lower toward the middle.
  const lid = [0, 0, 0, 0, 0, 0, 1, 3][s]
  const tip = [0, 0, 0, 0, 0, 0, 0.8, 2.4][s]
  const brow = [null, null, null, null, [0, 3], null, [2, 4], [3.4, 4.5]][s]
  const by = y - ry - 7
  return (
    <>
      <g className="cassie-eyes" style={{ transformOrigin: `60px ${R(y)}px` }}>
        {EYES.map((x) => {
          const k = x < 60 ? 1 : -1
          const inner = x + k * (rx + 2)
          const outer = x - k * (rx + 2)
          return happy ? (
            <path key={x} className="cassie-line" d={`M${x - 7} ${R(y + 3)}Q${x} ${R(y - 8)} ${x + 7} ${R(y + 3)}`} strokeWidth={4.5} />
          ) : (
            <g key={x}>
              <ellipse className="cassie-eye" cx={x} cy={R(y)} rx={rx} ry={ry} />
              {s <= 2 && <circle className="cassie-own" cx={R(x + rx * 0.35)} cy={R(y - ry * 0.4)} r={[2.6, 2.2, 1.6][s]} />}
              {lid > 0 && <path className="cassie-own" d={`M${outer} ${R(y - ry - 2)}H${inner}V${R(y - ry + lid + tip)}L${outer} ${R(y - ry + lid - tip)}Z`} />}
            </g>
          )
        })}
      </g>
      {EYES.map((x) => {
        const k = x < 60 ? 1 : -1
        if (s === 5) return <path key={x} className="cassie-line" d={`M${x - 8} ${R(by + 1.5)}Q${x} ${R(by - 4)} ${x + 8} ${R(by + 1.5)}`} strokeWidth={3.8} />
        if (!brow) return null
        return <path key={x} className="cassie-line" d={`M${x - k * 8} ${R(by - brow[0])}L${x + k * 7} ${R(by + brow[0] * 0.4)}`} strokeWidth={brow[1]} />
      })}
    </>
  )
}

/** How far down her drawing (its grid, as in CassieStage) her head starts at a level, 1 to 8. */
export const cassieTop = (level: number) => body(level - 1).top

const nums = (d: string) => d.match(/-?[\d.]+/g)!.map(Number)
const MORPH_MS = 320

interface Props {
  /** Cassie's level, 1 to 8. */
  level: number
  /** Good news for her: happy eyes (^^). */
  happy?: boolean
  /** Big, on a setup: she floats over her shadow, blinks now and then, and reshapes when her level changes. */
  float?: boolean
  /** Cropped to her sides and foot, to stand in a row with the others. */
  close?: boolean
  /** With `float`: what she says, over her head, rising and falling with her. */
  children?: ReactNode
}

export function CassieStage({ level, happy = false, float = false, close = false, children }: Props) {
  const s = Math.max(0, Math.min(STEPS - 1, level - 1))
  const { d, top, eyeY } = body(s)
  const path = useRef<SVGPathElement>(null)
  const shown = useRef(d)
  const [blink, setBlink] = useState(false)
  const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

  // From one level's outline to the next, number by number (every level's outline has the same steps).
  useLayoutEffect(() => {
    const el = path.current
    const from = shown.current
    shown.current = d
    if (!el || !float || still || from === d) return el?.setAttribute('d', d)
    const a = nums(from)
    const b = nums(d)
    const words = d.split(/-?[\d.]+/)
    const t0 = performance.now()
    let frame = 0
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / MORPH_MS)
      const e = 1 - (1 - k) ** 3
      el.setAttribute('d', words.map((w, i) => w + (i < b.length ? R(a[i] + (b[i] - a[i]) * e) : '')).join(''))
      if (k < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(frame)
      el.setAttribute('d', d)
    }
  }, [d, float, still])

  // A blink every few seconds, as the coach's.
  useEffect(() => {
    if (!float || still) return
    let timer = 0
    const next = () => {
      timer = window.setTimeout(() => {
        setBlink(true)
        timer = window.setTimeout(() => {
          setBlink(false)
          next()
        }, COACH_BLINK_MS)
      }, blinkGap())
    }
    next()
    return () => clearTimeout(timer)
  }, [float, still])

  const svg = (
    <svg className={`cassie-stage ${blink ? 'blink' : ''}`} data-level={s + 1} viewBox={close ? '10 2 100 110' : '0 2 120 124'} role="img" aria-label={`Cassie, level ${s + 1}`}>
      <g className="cassie-in">
        <path ref={path} className="cassie-body" d={shown.current} />
        {/* Keyed by her level, so her new face fades in as she reshapes. */}
        <g key={float ? s : undefined} className={float ? 'cassie-face' : undefined}>
          <Face s={s} y={eyeY} happy={happy} />
        </g>
      </g>
    </svg>
  )
  if (!float) return svg
  return (
    // --top: how far down her drawing her head starts, so what she says sits just over it at any level.
    <span className="cassie-float" style={{ '--top': R((top - 2) / 124) } as CSSProperties}>
      <span className="cassie-shadow" aria-hidden />
      <span className="cassie-bob">
        {children}
        {svg}
      </span>
    </span>
  )
}
