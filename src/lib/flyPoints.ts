/** How big the points are written in the chip (.points-chip). */
const CHIP_FONT = 17
const FLIGHT_MS = 450

/**
 * Points leave a square of the board and fly, in a curve, to where they count (the element marked `data-points`),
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
  const halfW = chip.offsetWidth / 2
  const halfH = chip.offsetHeight / 2
  const start = { x: from.left + from.width / 2, y: from.top + from.height / 2 }
  const end = { x: to.left + to.width / 2, y: to.top + to.height / 2 }
  const bend = { x: (start.x + end.x) / 2, y: Math.min(start.y, end.y) - 50 }
  // It sets off as big as the number on the square (28% of it).
  const big = Math.max(1, (from.width * 0.28) / CHIP_FONT)
  const frames = Array.from({ length: 17 }, (_, i): Keyframe => {
    const t = i / 16
    const at = (a: number, b: number, c: number) => (1 - t) ** 2 * a + 2 * (1 - t) * t * b + t ** 2 * c
    return { translate: `${at(start.x, bend.x, end.x) - halfW}px ${at(start.y, bend.y, end.y) - halfH}px`, scale: `${big + (0.8 - big) * t}` }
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
