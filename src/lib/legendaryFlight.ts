// The one effect on a board, for a sacrifice that works (Brilliant, and Legendary where few would find it): the board darkens but for the way, the piece jumps, hangs over its
// square and drops, and a wave in the verdict's colour from where it lands brings the light back square by square. The app's boards
// (Board.tsx) and the Get started page's (start/showBoard.ts) both play it from here.

/** A square as you see it: columns from the left, rows from the top, 0 to 7. */
export type Spot = [column: number, row: number]

/**
 * In ms, and the same for every move, as the sound is (playLegendary): across by `there`, up all the while until it drops
 * at `drop`, down at `land` with the boom, and settled by `rest`.
 */
export const FLIGHT = { there: 340, drop: 470, land: 560, rest: 700 }
/** From one square away to this many, the launch goes from slow to fast: a long way has to be covered by the same beat. */
const FAR = 4

/** How far up it goes, in per cent of a square. */
const HIGH = 74
/** How long before it lands it has reached a piece on that square, and how long that one takes to go. */
export const CONTACT_MS = 25
export const TAKEN_MS = 70
export const TAKEN: Keyframe[] = [{ scale: 1, opacity: 1 }, { scale: '1.1 0.6', opacity: 0 }]

/** The board gives as it's hit. */
export const BUMP: Keyframe[] = [{ scale: 1.004 }, { scale: 1.014, offset: 0.2, easing: 'ease-out' }, { scale: 1 }]
export const BUMP_MS = 190

/** The dark and the wave, as RGB; how dark it gets, and how fast the wave runs (ms a square). */
const NIGHT = [10, 8, 26]
export const WAVES = { legendary: [150, 104, 255], brilliant: [40, 214, 208] }
const DARKNESS = 0.64
const WAVE_MS = 54
/** Corner to corner, and faded. */
const WAVE_OVER_MS = 900

const within = (t: number, from: number, to: number) => Math.max(0, Math.min(1, (t - from) / (to - from)))

/**
 * The flight as keyframes, one every 10 ms: a single motion, so it never stops and starts again on the way. A short move
 * leaves its square slowly and a long one shoots off; both hang over the square, fall faster and faster, and give a little
 * as they land. It never leaves the board: on the top row it only comes nearer. (The lift is part of `translate`: in
 * `transform` it would turn with a piece that `turns`, and swing it out to the side.) `origin` is the piece's middle, if
 * its own transform has moved it.
 */
export function flightOf([x, y]: Spot, [u, v]: Spot, { turns = false, origin = '50% 50%' } = {}): Keyframe[] {
  const { there, drop, land, rest } = FLIGHT
  const far = within(Math.hypot(u - x, v - y), 1, FAR)
  const keys: Keyframe[] = []
  for (let t = 0; t <= rest; t += 10) {
    const k = within(t, 0, there) ** (1.3 - 0.68 * far)
    const across = k * k * k * (10 - 15 * k + 6 * k * k)
    const up = t < drop ? 1 - (1 - (t / drop) ** (1.45 - 0.55 * far)) ** 3 : 1 - within(t, drop, land) ** 2
    const high = HIGH * (y === 0 ? across : 1) * (v === 0 ? 1 - across : 1)
    const give = t > land ? 0.07 * Math.sin(Math.PI * Math.sqrt(within(t, land, rest))) : 0
    const size = 1 + 0.22 * up
    keys.push({
      translate: `${(x - u) * 100 * (1 - across)}% ${(y - v) * 100 * (1 - across) - high * up + give * 40}%`,
      scale: `${size + give * 0.6} ${size - give}`,
      rotate: `${turns ? 360 * across : 0}deg`,
      transformOrigin: origin,
      offset: t / rest,
    })
  }
  return keys
}

/** The squares a move passes over, its own two among them. */
export function wayOf([x, y]: Spot, [u, v]: Spot): Set<string> {
  const way = new Set([`${x},${y}`])
  const dx = Math.sign(u - x)
  const dy = Math.sign(v - y)
  const knight = Math.abs((u - x) * (v - y)) === 2
  const wide = Math.abs(u - x) > Math.abs(v - y)
  let i = x
  let j = y
  while (i !== u || j !== v) {
    if (!knight) {
      i += dx
      j += dy
    } else if (wide ? i !== u : j === v) i += dx
    else j += dy
    way.add(`${i},${j}`)
  }
  return way
}

type Cell = (x: number, y: number) => number[] | null

/** On a canvas of eight by eight pixels, one a square. */
function paint(context: CanvasRenderingContext2D, cell: Cell) {
  const image = context.createImageData(8, 8)
  for (let i = 0; i < 64; i++) {
    const c = cell(i % 8, i >> 3)
    if (c) image.data.set([c[0], c[1], c[2], c[3] * 255], i * 4)
  }
  context.putImageData(image, 0, 0)
}

interface Light {
  /** Over the pieces; none when the piece is on its square already. */
  dark?: CanvasRenderingContext2D
  /** Under the pieces. */
  glow: CanvasRenderingContext2D
  from: Spot
  to: Spot
  /** The wave's colour. */
  wave: number[]
}

/**
 * The effect's light, drawn by the flight's own clock so it keeps to the piece, frame for frame: dark as it goes up, and
 * the wave from where and when it lands. Without a flight it has landed already. Done on the frame it lands, or as soon
 * as it's no longer `going`.
 */
export function followFlight(flight: Animation | null, { dark, glow, from, to, wave }: Light, going: () => boolean) {
  const { land } = FLIGHT
  const way = wayOf(from, to)
  const now = () => Number(document.timeline.currentTime)
  const began = now() - land
  const clock = () => (!flight ? now() - began : flight.startTime === null ? 0 : (now() - Number(flight.startTime)) * flight.playbackRate)
  return new Promise<void>((landed) => {
    const step = () => {
      if (!going()) return landed()
      const t = clock()
      const since = (x: number, y: number) => t - land - Math.hypot(x - to[0], y - to[1]) * WAVE_MS
      if (dark) paint(dark, (x, y) => (way.has(`${x},${y}`) ? null : [...NIGHT, DARKNESS * within(t, 0, 120) * (1 - within(since(x, y), 0, 80))]))
      paint(glow, (x, y) => {
        const s = since(x, y)
        return s < 0 ? null : [...wave, 0.72 * (s < 60 ? 0.4 + (0.6 * s) / 60 : Math.max(0, 1 - (s - 60) / 290))]
      })
      if (t >= land) landed()
      if (t < land + WAVE_OVER_MS) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  })
}
