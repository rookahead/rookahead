// A mated king falling over, for a solved puzzle (Board.tsx): knocked back a little, it tips over its foot faster and
// faster, lands flat in the middle of its square, and its head bounces twice.

/** In ms: knocked back, falling, then each bounce. */
const BACK_MS = 110
const DOWN_MS = 400
const BOUNCES = [
  { ms: 170, lift: 10 },
  { ms: 100, lift: 3 },
]
const LANDS_MS = BACK_MS + DOWN_MS
export const FALL_MS = BOUNCES.reduce((ms, b) => ms + b.ms, LANDS_MS)

/** How far back it's knocked, in degrees. */
const BACK = 5

/** Half the king's width and height, in per cent of its square. */
const HALF_WIDE = 26
const HALF_TALL = 41

/** How far over it is at `t` ms: 0 standing, 90 flat. */
function angleAt(t: number) {
  if (t <= BACK_MS) return -BACK * Math.sin((Math.PI / 2) * (t / BACK_MS))
  if (t <= LANDS_MS) return -BACK + (90 + BACK) * ((t - BACK_MS) / DOWN_MS) ** 2.4
  let from = LANDS_MS
  for (const { ms, lift } of BOUNCES) {
    const k = (t - from) / ms
    if (k <= 1) return 90 - lift * 4 * k * (1 - k)
    from += ms
  }
  return 90
}

/**
 * Where its middle is when it's this far over, from the middle of where it stood, in per cent of a square. It tips over
 * the corner of its foot, which slides back under it as it goes; the ground comes up with it, so it ends where it began.
 */
function middleAt(degrees: number): [x: number, y: number] {
  const a = (Math.abs(degrees) * Math.PI) / 180
  const [sin, cos] = [Math.sin(a), Math.cos(a)]
  const x = (HALF_WIDE * (1 - cos) + HALF_TALL * sin) * (1 - sin)
  const ground = HALF_TALL * cos + HALF_WIDE * (1 - cos)
  return [Math.sign(degrees) * x, ground - (HALF_TALL * cos + HALF_WIDE * sin)]
}

/**
 * The fall as keyframes, one every 10 ms, to the right (1) or the left (-1), turning on the middle of the square.
 * `middle` is how far down its square the standing king's own middle is, in per cent (the piece sets differ).
 */
export function fallOf(side: 1 | -1, middle: number): Keyframe[] {
  const above = 50 - middle
  const keys: Keyframe[] = []
  for (let t = 0; t <= FALL_MS; t += 10) {
    const degrees = angleAt(t)
    const a = (degrees * Math.PI) / 180
    const [x, y] = middleAt(degrees)
    // Turning on the square's middle swings the king's own middle round it: take that out, and end on the square's.
    const [swingX, swingY] = [above * Math.sin(a), above * (1 - Math.cos(a))]
    const settle = above * Math.sin(Math.max(0, a))
    keys.push({
      offset: t / FALL_MS,
      rotate: `${(side * degrees).toFixed(2)}deg`,
      translate: `${(side * (x - swingX)).toFixed(2)}% ${(y - swingY + settle).toFixed(2)}%`,
    })
  }
  return keys
}
