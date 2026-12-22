import { describe, expect, it } from 'vitest'
import { embersPath, fireStep, flamePath } from './flame'

describe('the streak’s fire', () => {
  it('grows at 7, 30 and 100 days', () => {
    expect([0, 1, 6, 7, 29, 30, 99, 100, 400].map(fireStep)).toEqual([0, 0, 0, 1, 1, 2, 2, 3, 3])
  })

  it('is one closed shape, within its size at any moment', () => {
    for (let t = 0; t < 20; t += 0.7) {
      const d = flamePath(150, 286, 200, 250, t, 1)
      expect(d.match(/M/g)).toHaveLength(1)
      expect(d.endsWith('Z')).toBe(true)
      const at = d.slice(1, -1).split('L').map((p) => p.split(' ').map(Number))
      expect(at.flat().every(Number.isFinite)).toBe(true)
      expect(Math.min(...at.map(([, y]) => y))).toBeGreaterThan(286 - 250 * 1.07)
      expect(Math.max(...at.map(([, y]) => y))).toBe(286)
      expect(Math.max(...at.map(([x]) => Math.abs(x - 150)))).toBeLessThan(140)
    }
  })

  it('has as many embers as asked', () => {
    expect(embersPath(150, 286, 200, 250, 3, 7).match(/M/g)).toHaveLength(7)
    expect(embersPath(150, 286, 200, 250, 3, 0)).toBe('')
  })
})
