import { describe, expect, it } from 'vitest'
import { dated, linePoints, ruled, sampled } from './ratingLine'

const on = (d: number, rating: number, hour = 12) => ({ at: new Date(2026, 8, d, hour).getTime(), rating })

describe('linePoints', () => {
  it('goes game by game over a few days', () => {
    const games = [on(1, 1500), on(1, 1508, 13), on(2, 1516)]
    expect(linePoints(games)).toEqual(games)
  })

  it('goes by where each day ended over many', () => {
    const games = Array.from({ length: 14 }, (_, d) => [on(d + 1, 1500 + d), on(d + 1, 1600 + d, 20)]).flat()
    expect(linePoints(games).map((p) => p.rating)).toEqual(Array.from({ length: 14 }, (_, d) => 1600 + d))
  })

  it('thins a long history, keeping its two ends', () => {
    const years = Array.from({ length: 1500 }, (_, d) => on(d + 1, d))
    const line = linePoints(years)
    expect(line).toHaveLength(180)
    expect([line[0].rating, line[179].rating]).toEqual([0, 1499])
  })
})

describe('sampled', () => {
  it('goes through the points, and never above or below them', () => {
    const ys = [0, 10, 10, 3, 8]
    const curve = sampled(ys, 401)
    ys.forEach((y, i) => expect(curve[i * 100]).toBeCloseTo(y))
    expect(Math.max(...curve)).toBeLessThanOrEqual(10.0001)
    expect(Math.min(...curve)).toBeGreaterThanOrEqual(-0.0001)
  })
})

describe('ruled and dated', () => {
  it('rules at round ratings around the line', () => {
    expect(ruled(1324, 1705)).toEqual([1800, 1600, 1400, 1200])
    expect(ruled(1843, 1878)).toEqual([1880, 1870, 1860, 1850, 1840])
    expect(ruled(1500, 1500)).toEqual([1510, 1500])
  })

  it('names each date once', () => {
    expect(dated([on(1, 1), on(1, 2, 13), on(1, 3, 14), on(2, 4)], 4).map((d) => d.label)).toEqual(['1 Sept', '2 Sept'])
  })
})
