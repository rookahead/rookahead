import { describe, expect, it } from 'vitest'
import { askLine, hintLine, overLine, rightLine, turnOf, wrongLine } from './puzzleTalk'
import { parsePuzzleLine, type Puzzle } from './puzzles'

const puzzle = (line: string) => parsePuzzleLine(line) as Puzzle
const MATE_IN_2 = puzzle('XPBtt r3r1k1/pp3p1R/2nb1p2/8/4B1N1/4P3/PP3P2/2K5_b_-_-_0_25 d6e5,g4h6,g8f8,h7f7 1559 mate,mateIn2,middlegame,short')
const FORK = puzzle('AZ5C4 6Q1/2k1p2p/5n2/5q2/2pP4/3bPNK1/1P3PPP/2B4R_w_-_-_9_20 g8g5,f6e4,g3h4,e4g5 1506 crushing,fork,middlegame,short')

describe('before it’s over', () => {
  it('gives nothing away', () => {
    const said = [0, 1, 2, 3, 4, 5].flatMap((n) => [askLine(n), askLine(n, true), rightLine(n, 1, true), rightLine(n, 2, true), wrongLine(n)])
    for (const line of said) expect(line).not.toMatch(/mate|check|captur|sacrific|fork|pin|loose|wins?\b|pawn|knight|bishop|rook|queen|king/i)
  })

  it('tells you to take your time only once you have', () => {
    for (let n = 0; n < 12; n++) expect(askLine(n)).not.toContain('Take your time')
    expect(askLine(0, true)).toBe('Take your time. I’ll wait.')
  })

  it('names only the piece on a hint', () => {
    expect(hintLine('n')).toBe('It’s this knight. The rest is on you.')
  })

  it('takes turns', () => {
    const n = turnOf('a')
    expect(turnOf('a')).toBe(n)
    expect(turnOf('b')).toBe(n + 1)
    expect(askLine(n)).not.toBe(askLine(n + 1))
    expect(wrongLine(1)).not.toBe(wrongLine(2))
    expect(rightLine(n, 1, false)).not.toBe(rightLine(n, 2, false))
  })
})

describe('overLine', () => {
  it('says the idea, with a joke', () => {
    expect(overLine(FORK, 0, false)).toBe('Your knight forked the king and the queen. Classic knight.')
    expect(overLine(MATE_IN_2, 0, false)).toBe('Checkmate. Their king had other plans.')
    expect(overLine({ ...FORK, themes: ['middlegame'] }, 0, false)).toBe('You won the queen. They’ll miss it.')
  })

  it('says only the idea after a miss', () => {
    expect(overLine(FORK, 0, true)).toBe('There it was. Your knight forks the king and the queen.')
    expect(overLine(MATE_IN_2, 0, true)).toBe('There it was. Checkmate.')
  })
})
