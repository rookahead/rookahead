const FLIGHT_MS = 500
/** How wide it is as it lands, about as the change beside your rating. */
const LANDS_AT = 30

/**
 * The points' square leaves the board and flies, in a curve, to where they count (the element marked `data-points`),
 * shrinking on the way; then `done`. Returns a way to call it off (`done` isn't called).
 */
export function flyPoints(text: string, from: DOMRect, done: () => void): () => void {
  const target = document.querySelector('[data-points]')
  if (!target) {
    done()
    return () => {}
  }
  const to = target.getBoundingClientRect()
  const chip = document.createElement('span')
  chip.className = 'points-chip'
  chip.textContent = text
  chip.setAttribute('aria-hidden', 'true')
  document.body.append(chip)
  Object.assign(chip.style, { width: `${from.width}px`, height: `${from.height}px`, fontSize: `${from.width * 0.312}px` })
  const start = { x: from.left + from.width / 2, y: from.top + from.height / 2 }
  const end = { x: to.left + to.width / 2, y: to.top + to.height / 2 }
  // It comes down on it from above, so as not to cross your rating; or straight down, when that's under the board.
  const bend = { x: start.x, y: from.bottom < to.top ? (start.y + end.y) / 2 : end.y - 110 }
  const frames = Array.from({ length: 21 }, (_, i): Keyframe => {
    const t = i / 20
    const at = (a: number, b: number, c: number) => (1 - t) ** 2 * a + 2 * (1 - t) * t * b + t ** 2 * c
    return {
      translate: `${at(start.x, bend.x, end.x) - from.width / 2}px ${at(start.y, bend.y, end.y) - from.height / 2}px`,
      scale: `${1 + (LANDS_AT / from.width - 1) * t}`,
      opacity: t > 0.93 ? 0.5 : 1,
    }
  })
  const flight = chip.animate(frames, { duration: FLIGHT_MS, easing: 'cubic-bezier(0.5, 0, 0.6, 1)', fill: 'both' })
  flight.onfinish = () => {
    chip.remove()
    done()
  }
  return () => {
    flight.onfinish = null
    flight.cancel()
    chip.remove()
  }
}
