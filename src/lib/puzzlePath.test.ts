import { describe, expect, it } from 'vitest'
import { chapterAt, chapterNeed, xpFromHistory } from './puzzlePath'

describe('chapters by XP', () => {
  it('takes 100 XP for the first chapter, 25 more each after', () => {
    expect([0, 1, 2].map(chapterNeed)).toEqual([100, 125, 150])
  })

  it('says the chapter, the XP in it, and what it takes', () => {
    expect(chapterAt(0)).toEqual({ index: 0, into: 0, need: 100 })
    expect(chapterAt(160)).toEqual({ index: 1, into: 60, need: 125 })
    expect(chapterAt(225)).toEqual({ index: 2, into: 0, need: 150 })
  })

  it('gives progress from before XP a fair start', () => {
    expect(xpFromHistory(10, 15)).toBe(90)
  })
})
