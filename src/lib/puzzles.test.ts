import { describe, expect, it } from 'vitest'
import { mainTheme, dailyIndex, dailyNumber, numberedDay, dayDate, dayNumber, DIFFICULTY, localDayNumber, newRating, parsePuzzleLine, pickBand, playerColor, puzzleGoal, revealSolution, solvedLine, sprintRating, startSolve, themeLabels, tryMove, type Puzzle } from './puzzles'

const MATE_IN_2 = 'XPBtt r3r1k1/pp3p1R/2nb1p2/8/4B1N1/4P3/PP3P2/2K5_b_-_-_0_25 d6e5,g4h6,g8f8,h7f7 1559 mate,mateIn2,middlegame,short'
const puzzle = (line: string) => parsePuzzleLine(line) as Puzzle

describe('parsePuzzleLine', () => {
  it('reads a shard line', () => {
    expect(puzzle(MATE_IN_2)).toEqual({
      id: 'XPBtt',
      fen: 'r3r1k1/pp3p1R/2nb1p2/8/4B1N1/4P3/PP3P2/2K5 b - - 0 25',
      moves: ['d6e5', 'g4h6', 'g8f8', 'h7f7'],
      rating: 1559,
      themes: ['mate', 'mateIn2', 'middlegame', 'short'],
    })
  })

  it('rejects junk', () => {
    expect(parsePuzzleLine('')).toBeNull()
    expect(parsePuzzleLine('abc def')).toBeNull()
    expect(parsePuzzleLine('id not_a_fen e2e4,e7e5 1500 fork')).toBeNull()
    expect(parsePuzzleLine('id 8/8/8/8/8/8/8/K6k_w_-_-_0_1 e2e4 notanumber fork')).toBeNull()
  })
})

describe('solving', () => {
  it('plays the opponent move first and the player is the side after it', () => {
    const p = puzzle(MATE_IN_2)
    expect(startSolve(p).played).toEqual(['d6e5'])
    expect(playerColor(p)).toBe('white')
  })

  it('solves move by move, with the replies', () => {
    const p = puzzle(MATE_IN_2)
    const first = tryMove(p, startSolve(p), 'g4h6')
    expect(first.result).toBe('correct')
    expect(first.reply).toBe('g8f8')
    expect(first.state.played).toEqual(['d6e5', 'g4h6', 'g8f8'])
    const last = tryMove(p, first.state, 'h7f7')
    expect(last.result).toBe('solved')
    expect(last.state.solved).toBe(true)
    expect(last.state.failed).toBe(false)
  })

  it('a wrong move fails the puzzle but leaves the board as it was', () => {
    const p = puzzle(MATE_IN_2)
    const wrong = tryMove(p, startSolve(p), 'e4h7')
    expect(wrong.result).toBe('wrong')
    expect(wrong.state.played).toEqual(['d6e5'])
    expect(wrong.state.failed).toBe(true)
    const retry = tryMove(p, wrong.state, 'g4h6')
    expect(retry.result).toBe('correct')
    expect(retry.state.failed).toBe(true)
  })

  it('accepts another mate on the last move', () => {
    const p = puzzle('ALT 6k1/6pp/8/8/8/8/8/RR4K1_b_-_-_0_1 g8h8,a1a8 900 mate,mateIn1')
    expect(tryMove(p, startSolve(p), 'b1b8').result).toBe('solved')
    expect(tryMove(p, startSolve(p), 'b1b7').result).toBe('wrong')
  })

  it('promotion must match', () => {
    const p = puzzle('PRO k7/4P3/8/8/8/8/8/K7_b_-_-_0_1 a8b7,e7e8q 900 promotion')
    expect(tryMove(p, startSolve(p), 'e7e8n').result).toBe('wrong')
    expect(tryMove(p, startSolve(p), 'e7e8q').result).toBe('solved')
  })

  it('reveals the rest of the solution', () => {
    const p = puzzle(MATE_IN_2)
    const shown = revealSolution(p, tryMove(p, startSolve(p), 'g4h6').state)
    expect(shown.played).toEqual(p.moves)
    expect(shown.revealed).toBe(true)
    expect(shown.solved).toBe(false)
  })
})

describe('dailyNumber', () => {
  it('counts from the first one, 18 October 2026', () => {
    expect([dailyNumber(dayNumber(new Date('2026-10-18T09:00Z'))), dailyNumber(dayNumber(new Date('2026-12-31T09:00Z')))]).toEqual([1, 75])
    expect(numberedDay(dailyNumber(364))).toBe(364)
  })
})

describe('newRating', () => {
  it('moves fast at first, then settles', () => {
    expect(newRating(1500, 1500, true, 0)).toBe(1530)
    expect(newRating(1500, 1500, false, 0)).toBe(1470)
    expect(newRating(1500, 1500, true, 10)).toBe(1516)
    expect(newRating(1500, 1500, true, 50)).toBe(1508)
  })

  it('wins less against an easier puzzle', () => {
    expect(newRating(1500, 1100, true, 50)).toBeLessThan(1503)
    expect(newRating(1500, 1100, false, 50)).toBeLessThan(1487)
  })
})

describe('pickBand', () => {
  const bands = [400, 500, 600, 2800]
  it('picks a band around the rating', () => {
    expect(pickBand(550, bands, () => 0.5)).toBe(500)
    expect(pickBand(550, bands, () => 1)).toBe(600)
    expect(pickBand(550, bands, () => 0)).toBe(400)
  })

  it('clamps to the bands that exist', () => {
    expect(pickBand(100, bands, () => 0.5)).toBe(400)
    expect(pickBand(3200, bands, () => 0.5)).toBe(2800)
    expect(pickBand(1500, bands, () => 0.5)).toBe(600)
  })
})

describe('dailyIndex', () => {
  it('counts UTC days from 2026-01-01 and wraps', () => {
    expect(dailyIndex(new Date(Date.UTC(2026, 0, 1, 23, 59)), 1000)).toBe(0)
    expect(dailyIndex(new Date(Date.UTC(2026, 0, 2)), 1000)).toBe(1)
    expect(dailyIndex(new Date(Date.UTC(2026, 0, 3)), 2)).toBe(0)
    expect(dailyIndex(new Date(Date.UTC(2025, 11, 31)), 1000)).toBe(999)
  })

  it('turns a day number back into its date', () => {
    expect(dayDate(331).toISOString().slice(0, 10)).toBe('2026-11-28')
    for (const d of [-3, 0, 331]) expect(dayNumber(dayDate(d))).toBe(d)
  })
})

describe('themeLabels', () => {
  it('names the tactics and leaves out bookkeeping themes', () => {
    expect(themeLabels(['crushing', 'fork', 'middlegame', 'short', 'mateIn2', 'backRankMate'])).toEqual(['Fork', 'Middlegame', 'Mate in 2', 'Back rank mate'])
  })
})

describe('sprintRating', () => {
  it('starts easy and climbs to a cap', () => {
    expect(sprintRating(0)).toBe(600)
    expect(sprintRating(10)).toBe(1200)
    expect(sprintRating(100)).toBe(2800)
    expect(sprintRating(0, 1400)).toBe(1400)
    expect(sprintRating(5, 1400)).toBe(1700)
  })
})

describe('DIFFICULTY', () => {
  it('shifts the pick around your rating', () => {
    expect(DIFFICULTY.easiest.offset).toBe(-600)
    expect(DIFFICULTY.normal.offset).toBe(0)
    expect(DIFFICULTY.hardest.offset).toBe(600)
  })
})

describe('localDayNumber', () => {
  it('turns over at your own midnight, wherever you are', () => {
    // Local times: the same calendar day all the way to 23:59, the next from 00:00.
    expect(localDayNumber(new Date(2026, 0, 1, 0, 30))).toBe(0)
    expect(localDayNumber(new Date(2026, 0, 1, 23, 59))).toBe(0)
    expect(localDayNumber(new Date(2026, 0, 2, 0, 0))).toBe(1)
    expect(localDayNumber(new Date(2026, 9, 20, 2, 0))).toBe(localDayNumber(new Date(2026, 9, 20, 22, 0)))
  })
})

const FORK = 'AZ5C4 6Q1/2k1p2p/5n2/5q2/2pP4/3bPNK1/1P3PPP/2B4R_w_-_-_9_20 g8g5,f6e4,g3h4,e4g5 1506 crushing,fork,middlegame,short'
const ROOK_UP = 'DuCe3 2rr4/p5pk/7p/1p2R3/4n2P/4N1P1/PR2nN2/7K_w_-_-_0_33 b2e2,e4g3,h1h2,g3e2 1504 crushing,fork,middlegame,short'
const QUEEN_FOR_KNIGHT = 'NW0LU r7/3p1p2/pp2k1p1/8/1Qn1q3/1P6/P5KP/R1BR4_w_-_-_1_29 g2f1,c4e3,c1e3,e4b4 1558 advantage,discoveredAttack,fork,middlegame,short'
const PROMOTES = 'S2RYu 4r1k1/1r2P2p/5Qp1/8/p1b5/Bq6/5PPP/R4RK1_b_-_-_0_30 c4f1,f6f8,e8f8,e7f8q 1003 advancedPawn,mate,mateIn2,middlegame,promotion,short'

describe('puzzleGoal', () => {
  it('names the mate and its length', () => {
    expect(puzzleGoal(puzzle(MATE_IN_2))).toBe('Find the checkmate in 2.')
    expect(puzzleGoal(puzzle(PROMOTES))).toBe('Find the checkmate in 2.')
  })

  it('names the piece the solution wins outright', () => {
    expect(puzzleGoal(puzzle(FORK))).toBe('Find the move that wins the queen.')
    // Coach hint off: the same line for every puzzle.
    expect(puzzleGoal(puzzle(FORK), false)).toBe('Find the best move.')
  })

  it('counts what the solution gives up, and leaves the set-up move out', () => {
    // Rxe2 takes a knight to set the puzzle up; the solution then takes a pawn and a rook for nothing.
    expect(puzzleGoal(puzzle(ROOK_UP))).toBe('Find the move that wins a rook.')
    // A knight goes for the queen: ahead, but not by a whole queen.
    expect(puzzleGoal(puzzle(QUEEN_FOR_KNIGHT))).toBe('Find the move that wins material.')
  })

  it('falls back to the best move when nothing is won', () => {
    const quiet = { ...puzzle(FORK), moves: ['g8g5', 'f6e4'], themes: ['equality'] }
    expect(puzzleGoal(quiet)).toBe('Find the best move for Black.')
  })
})

describe('solvedLine', () => {
  it('says what the idea was, from the themes', () => {
    expect(solvedLine(puzzle(MATE_IN_2))).toBe('Checkmate.')
    expect(solvedLine({ ...puzzle(FORK), moves: ['g8g5', 'f6e4'], themes: ['pin', 'middlegame'] })).toBe('The pin did the work.')
  })

  it('names the forking piece and what it hit', () => {
    expect(solvedLine(puzzle(FORK))).toBe('Your knight forked the king and the queen.')
    // Rxe2 sets it up; Ng3+ then hits the king and the rook on e2.
    expect(solvedLine(puzzle(ROOK_UP))).toBe('Your knight forked the king and the rook.')
  })

  it('names the piece the idea won', () => {
    expect(solvedLine({ ...puzzle(FORK), themes: ['skewer'] })).toBe('A skewer: the queen behind fell.')
    expect(solvedLine({ ...puzzle(ROOK_UP), themes: ['hangingPiece'] })).toBe('A loose rook, picked up.')
    // A knight for the queen isn't a whole queen won: the plain line.
    expect(solvedLine({ ...puzzle(QUEEN_FOR_KNIGHT), themes: ['discoveredAttack'] })).toBe('A discovered attack.')
  })

  it('has a plain line for themes without one', () => {
    expect(solvedLine({ ...puzzle(QUEEN_FOR_KNIGHT), themes: ['middlegame', 'short'] })).toBe('Nicely found.')
    expect(solvedLine({ ...puzzle(FORK), themes: ['middlegame', 'short'] })).toBe('Nicely found. It won the queen.')
  })
})

describe('mainTheme', () => {
  it('names the idea before the mate, and the mate before the part of the game', () => {
    expect(mainTheme(['middlegame', 'mateIn2', 'fork', 'short'])).toBe('Fork')
    expect(mainTheme(['endgame', 'mate', 'mateIn1', 'oneMove'])).toBe('Mate in 1')
    expect(mainTheme(['crushing', 'rookEndgame', 'long'])).toBe('Rook endgame')
    expect(mainTheme(['short'])).toBe('Tactic')
  })
})
