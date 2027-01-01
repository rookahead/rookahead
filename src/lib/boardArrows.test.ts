import { describe, expect, it } from 'vitest'
import { arrowsSvg, squaresSvg } from './boardArrows'

const points = (svg: string) => /d="M([^"]+)Z"/.exec(svg)![1].split('L').map((p) => p.split(' ').map(Number))

describe('arrowsSvg', () => {
  it('bends a knight’s arrow like its move, and goes straight past a piece on the bend', () => {
    expect(points(arrowsSvg([{ from: 'b8', to: 'a6', kind: 'best' }], []))).toHaveLength(9)
    expect(points(arrowsSvg([{ from: 'b8', to: 'a6', kind: 'best' }], ['b7']))).toHaveLength(7)
  })

  it('turns with the board', () => {
    const white = points(arrowsSvg([{ from: 'e2', to: 'e4', kind: 'alt' }], []))
    const black = points(arrowsSvg([{ from: 'e2', to: 'e4', kind: 'alt' }], [], 'black'))
    expect(black.map(([x, y]) => [(8 - x).toFixed(2), (8 - y).toFixed(2)])).toEqual(white.map(([x, y]) => [x.toFixed(2), y.toFixed(2)]))
  })

  it('stops short of a piece, and shorter when another comes in beside it', () => {
    const tip = (svg: string) => Math.min(...points(svg).map(([, y]) => y))
    const list = [{ from: 'd1', to: 'd7', kind: 'threat' as const }]
    const free = tip(arrowsSvg(list, []))
    const onto = tip(arrowsSvg(list, ['d7']))
    const beside = tip(arrowsSvg([...list, { from: 'b5', to: 'd7', kind: 'threat' }], ['d7']))
    expect(free).toBeLessThan(onto)
    expect(onto).toBeLessThan(beside)
  })

  it('edges only the white ones on a pale board', () => {
    expect(arrowsSvg([{ from: 'e2', to: 'e4', kind: 'best' }], [], 'white', true)).toContain('rgba')
    expect(arrowsSvg([{ from: 'e2', to: 'e4', kind: 'best' }], [])).not.toContain('rgba')
    expect(arrowsSvg([{ from: 'e2', to: 'e4', kind: 'threat' }], [], 'white', true)).not.toContain('rgba')
  })

  it('fills a marked square whole, apart from the arrows, and turns it with the board', () => {
    const list = [{ from: 'a1', kind: 'threat' as const }, { from: 'e2', to: 'e4', kind: 'best' as const }]
    expect(arrowsSvg([list[0]], [])).toBe('')
    expect(squaresSvg(list).match(/<rect/g)).toHaveLength(1)
    expect(squaresSvg(list)).toContain('x="0" y="7" width="1" height="1"')
    expect(squaresSvg(list, 'black')).toContain('x="7" y="0"')
  })
})
