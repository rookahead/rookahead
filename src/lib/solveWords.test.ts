import { describe, expect, it } from 'vitest'
import { solveWords } from './solveWords'

describe('solveWords', () => {
  it('says Clean sweep for four or more of your moves, mate or not', () => {
    expect(solveWords(4, false)).toBe('Clean sweep')
    expect(solveWords(6, true)).toBe('Clean sweep')
  })

  it('says Mate found for a shorter mate, and Puzzle solved otherwise', () => {
    expect(solveWords(3, true)).toBe('Mate found')
    expect(solveWords(3, false)).toBe('Puzzle solved')
  })
})
