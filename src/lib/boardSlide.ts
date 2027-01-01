import type { Api } from '@lichess-org/chessground/api'
import type { Key } from '@lichess-org/chessground/types'
import type { Color } from './evaluation'
import { ANIMATION_MS, type Animation as Speed } from './settings'

/** What's being played: a game's clock in seconds (null without one), or a run against the clock (Sprint). */
export type Pace = { base: number; increment: number } | 'sprint' | null

/**
 * How long a piece takes to slide to its square, timed as Lichess does it. In a game it goes by how long one lasts
 * (40 moves of increment): at once in 1 min, 0.1 s in 3 min, up to 0.3 s from 7 min on. Anywhere else (`pace` left
 * out) it's the setting's own time.
 */
export function slideTime(animation: Speed, pace?: Pace): number {
  const ms = ANIMATION_MS[animation]
  if (pace === undefined || !ms) return ms
  if (pace === 'sprint') return animation === 'slow' ? 120 : 70
  const seconds = pace ? pace.base + 40 * pace.increment : 1200
  return Math.round(ms * Math.max(0, Math.min(1.2, (seconds - 60) / 300)))
}

/** A slide of so many files and ranks: Chessground's own curve (a cubic, in then out), which two Béziers draw exactly. */
export function slideOf([files, ranks]: readonly number[], orientation: Color): Keyframe[] {
  const side = orientation === 'white' ? 1 : -1
  const at = (rest: number) => `${files * side * rest}% ${-ranks * side * rest}%`
  return [
    { offset: 0, translate: at(100), easing: 'cubic-bezier(0.3333, 0, 0.6667, 0)' },
    { offset: 0.5, translate: at(50), easing: 'cubic-bezier(0.3333, 1, 0.6667, 1)' },
    { offset: 1, translate: '0% 0%' },
  ]
}

type PieceNode = HTMLElement & { cgKey?: Key; cgPiece?: string; cgFading?: boolean; cgDragging?: boolean }
type Slide = NonNullable<Api['state']['animation']['current']>
export type Ways = Slide['plan']['anims']

/**
 * Chessground moves a sliding piece itself, frame by frame, so it stutters while the page is busy (a review stepping
 * to its next move). Here it puts the piece on its square at once and the browser slides it there, which a busy page
 * can't hold up. The rest stays Chessground's: what's taken, and when the slide is over.
 * `wrap` again after a redrawAll, which starts Chessground's drawing afresh; `ways` is how far each piece is sliding.
 */
export function smoothSlides(cg: Api) {
  const { state } = cg
  let slide: Slide | undefined
  let ways: Ways = new Map()
  let glides: { piece: PieceNode; motion: Animation }[] = []
  const stop = () => {
    for (const { motion } of glides) motion.cancel()
    glides = []
  }
  const wrap = () => {
    const draw = state.dom.redrawNow
    state.dom.redrawNow = (skipSvg) => {
      const now = state.animation.current
      const fresh = now !== slide
      if (fresh) {
        stop()
        slide = now
        ways = now?.plan.anims ?? new Map()
        if (now && ways.size) now.plan = { ...now.plan, anims: new Map([...ways.keys()].map((key) => [key, [0, 0, 0, 0]])) }
      }
      draw(skipSvg)
      if (fresh && now && ways.size) glide(now)
      // Picked up on its way: it goes with the pointer.
      for (const { piece, motion } of glides) if (piece.cgDragging) motion.cancel()
    }
  }
  const glide = (now: Slide) => {
    const { frequency } = now
    for (const piece of state.dom.elements.board.querySelectorAll<PieceNode>('piece')) {
      const way = piece.cgKey && !piece.cgFading && ways.get(piece.cgKey)
      if (way) glides.push({ piece, motion: piece.animate(slideOf(way, state.orientation), 1 / frequency) })
    }
    const first = glides[0]?.motion
    if (!first) return
    // The browser starts it with its next frame, however late that is: Chessground waits, so both end together.
    now.frequency = 0
    const started = () => {
      now.start = Number(first.startTime ?? performance.now())
      now.frequency = frequency
    }
    first.ready.then(started, started)
  }
  wrap()
  return { wrap, stop, ways: () => ways }
}
