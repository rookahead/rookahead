import { useEffect, useRef } from 'react'
import { CHANGES } from '../lib/pieceOutlines'

/** A piece's turn, ms: it stands, crouches, leaps into the next and lands. */
const STILL = 560
const CROUCH = 190
const LEAP = 210
const LAND = 500
const TURN = STILL + CROUCH + LEAP + LAND
/** Where the foot ends (the outlines' 45 x 45 grid): the body over it stretches, the foot never moves. */
const FOOT = 34.2
const MIDDLE = 22.5

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)
const easeOut = (x: number) => 1 - (1 - x) ** 3

/** How tall the body is (1: as drawn) this many ms into its change. */
function stretch(ms: number) {
  if (ms < 0) return 1
  if (ms < CROUCH) return 1 - 0.2 * easeInOut(ms / CROUCH)
  if (ms < CROUCH + LEAP) return 0.8 + 0.44 * easeOut((ms - CROUCH) / LEAP)
  const u = clamp((ms - CROUCH - LEAP) / LAND)
  return 1 + 0.24 * Math.exp(-3.4 * u) * Math.cos(u * 3 * Math.PI) * (1 - u)
}

/** The outline `t` of the way from one piece to the next, its body `tall`. */
function outline(from: readonly number[], to: readonly number[], t: number, tall: number) {
  const wide = 1 + (1 - tall) * 0.55
  let d = ''
  for (let i = 0; i < from.length; i += 2) {
    let x = from[i] + (to[i] - from[i]) * t
    let y = from[i + 1] + (to[i + 1] - from[i + 1]) * t
    if (y < FOOT) {
      // Near the foot the body keeps its width, so the two never come apart.
      x = MIDDLE + (x - MIDDLE) * (1 + (wide - 1) * clamp((FOOT - y) / 6))
      y = FOOT + (y - FOOT) * tall
    }
    d += `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`
  }
  return d + 'Z'
}

/**
 * While Play looks for an opponent: a plain white pawn works its way up to a king, and round again. Each piece
 * crouches, stretches up as its outline flows into the next one's, and lands. With reduced motion it's a pawn, still.
 */
export function PieceMorph() {
  const path = useRef<SVGPathElement>(null)
  useEffect(() => {
    const shape = path.current
    if (!shape) return
    const draw = (at: number, t: number, tall: number) => shape.setAttribute('d', outline(CHANGES[at].from, CHANGES[at].to, t, tall))
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return draw(0, 0, 1)
    const began = performance.now()
    let frame = 0
    const tick = () => {
      const passed = performance.now() - began
      const change = (passed % TURN) - STILL
      draw(Math.floor(passed / TURN) % CHANGES.length, easeInOut(clamp((change - CROUCH - 20) / 330)), stretch(change))
      frame = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [])
  return (
    <svg className="piece-morph" viewBox="0 0 45 45" aria-hidden>
      <path ref={path} />
    </svg>
  )
}
