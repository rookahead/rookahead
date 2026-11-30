import { describe, expect, it } from 'vitest'
import { puzzleSession } from './puzzleAnalysis'
import { parsePuzzleLine } from './puzzles'
import { mainline, treeFromPgn } from './tree'

const LINE = 'S2RYu 4r1k1/1r2P2p/5Qp1/8/p1b5/Bq6/5PPP/R4RK1_b_-_-_0_30 c4f1,f6f8,e8f8,e7f8q 1003 advancedPawn,mate,mateIn2'
const puzzle = parsePuzzleLine(LINE)!

describe('a puzzle in Analysis', () => {
  it('opens on the engine, not on Game review', () => {
    const s = puzzleSession(puzzle, puzzle.moves)
    expect(s.engine).toBe(true)
    expect(s.review).toBeUndefined()
  })
  it('opens where you were to move, facing your side, with the moves given after it', () => {
    const s = puzzleSession(puzzle, puzzle.moves)
    expect(s.orientation).toBe('white')
    expect(s.currentPly).toBe(1)
    expect(mainline(treeFromPgn(s.pgn).tree).slice(1).map((n) => n.uci)).toEqual(puzzle.moves)
  })
})
