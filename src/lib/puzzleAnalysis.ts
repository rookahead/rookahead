// A puzzle opened in Analysis.
import { playerColor, type Puzzle } from './puzzles'
import type { Session } from './session'
import { addLine, createTree, mainlineToPgn, ROOT_ID } from './tree'

/** The Event of a puzzle's PGN, which tells it from a game. */
export const PUZZLE_EVENT = 'Lichess puzzle'

/** The puzzle from its start with `moves` played, open on the engine where you were to move. */
export function puzzleSession(puzzle: Puzzle, moves: string[]): Session {
  const { tree } = addLine(createTree(puzzle.fen), ROOT_ID, moves)
  // The side you played is "You"; the board faces it.
  const you = playerColor(puzzle)
  const pgn = mainlineToPgn(tree, {
    Event: PUZZLE_EVENT,
    Site: `https://lichess.org/training/${puzzle.id}`,
    White: you === 'white' ? 'You (White)' : 'White',
    Black: you === 'black' ? 'You (Black)' : 'Black',
  })
  return { pgn, orientation: you, currentPly: Math.min(1, moves.length), evals: {}, engine: true }
}
