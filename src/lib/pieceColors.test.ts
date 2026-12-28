import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BOARD_THEMES, boardColors } from '../components/Board'
import { DRAWN, pieceColors, recolor } from './pieceColors'

const drawing = (name: string) => readFileSync(`scripts/pieces/contour/${name}.svg`, 'utf8')

describe('the pieces’ colours', () => {
  it('are the drawings’ own on the app’s blue board', () => {
    expect(pieceColors(boardColors('theme', 'cobalt'))).toBe(DRAWN)
  })

  it('are a soft black everywhere else, with White’s edge from the board', () => {
    const all = Object.values(BOARD_THEMES).map(pieceColors)
    for (const c of all) expect([c.black, c.blackEdge]).toEqual(['#3e3e3e', '#191919'])
    expect(pieceColors(BOARD_THEMES.brown).whiteEdge).toBe('#5d4129')
    expect(new Set(all.map((c) => c.whiteEdge)).size).toBe(all.length)
  })

  it('leave none of the drawing’s colours behind', () => {
    const colors = pieceColors(BOARD_THEMES.brown)
    for (const side of ['white', 'black'])
      for (const role of ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king']) {
        const found = recolor(drawing(`${side}-${role}`), (part) => colors[part]).match(/#[0-9a-f]{6}\b/g) ?? []
        expect(found.length).toBeGreaterThan(0)
        for (const hex of found) expect(Object.values(colors)).toContain(hex)
      }
  })
})
