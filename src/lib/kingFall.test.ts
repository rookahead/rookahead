import { describe, expect, it } from 'vitest'
import { fallOf } from './kingFall'

/** Where the king's middle is in its square, and how far over it is, at a keyframe. */
function read(key: Keyframe, middle: number) {
  const degrees = parseFloat(String(key.rotate))
  const [x, y] = String(key.translate).split(' ').map(parseFloat)
  const a = (degrees * Math.PI) / 180
  const above = 50 - middle
  return { degrees, x: 50 + x + above * Math.sin(a), y: 50 + y - above * Math.cos(a) }
}

describe('fallOf', () => {
  for (const side of [1, -1] as const)
    for (const middle of [48.5, 50.75])
      it(`ends flat in the middle of its square (side ${side}, king's middle at ${middle}%)`, () => {
        const keys = fallOf(side, middle)
        const start = read(keys[0], middle)
        expect(start.degrees).toBeCloseTo(0)
        expect(start.x).toBeCloseTo(50)
        expect(start.y).toBeCloseTo(middle)
        const end = read(keys[keys.length - 1], middle)
        expect(end.degrees).toBe(90 * side)
        expect(end.x).toBeCloseTo(50, 1)
        expect(end.y).toBeCloseTo(50, 1)
      })

  it('never strays far from its square on the way', () => {
    for (const key of fallOf(1, 48.5)) {
      const { x, y } = read(key, 48.5)
      expect(Math.abs(x - 50)).toBeLessThan(15)
      expect(Math.abs(y - 50)).toBeLessThan(15)
    }
  })
})
