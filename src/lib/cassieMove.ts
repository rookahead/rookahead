import { Chess } from 'chess.js'
import type { AnalysisResult, StockfishEngine } from '../engine/Engine'
import { bookMove, candidates, decide, isComplete, pickLapse, soundMove } from './botMove'
import type { Color } from './evaluation'
import { ALL_MOVES, searchLimits, type Level } from './levels'
import type { OpeningBook } from './openings'

interface Turn {
  fen: string
  /** Moves played so far. */
  ply: number
  level: Level
  book: OpeningBook | null
  /** Her clock, in a timed game. */
  clockMs: number | null
  signal: AbortSignal
}

/**
 * Cassie's move: score every legal move, then choose like a player of the level's rating would (botMove.ts).
 * Null when it was called off, or nothing came back.
 */
export async function cassieMove(engine: StockfishEngine, { fen, ply, level, book, clockMs, signal }: Turn): Promise<string | null> {
  const turn: Color = fen.split(' ')[1] === 'b' ? 'black' : 'white'
  // Keep the last iteration that scored every move: the time limit can cut the next one off halfway.
  const legal = new Chess(fen).moves().length
  let complete: AnalysisResult['lines'] | null = null
  const result = await engine.analyze({
    fen,
    multiPv: ALL_MOVES,
    ...searchLimits(level, clockMs),
    signal,
    onUpdate: (r) => {
      if (isComplete(r.lines, legal)) complete = r.lines
    },
  })
  if (signal.aborted || !result?.lines.length) return null
  const moves = candidates(complete ?? result.lines, turn)
  const known = book && ply < level.bookPlies ? bookMove(moves, fen, book.isBook) : null
  if (known) return known
  const step = decide(moves, level.style)
  if ('move' in step) return step.move
  // A lapse: of the bad moves, the one that looks fine at a glance.
  const glance = await engine.analyze({ fen, multiPv: ALL_MOVES, depth: 1, signal })
  if (signal.aborted || !glance) return null
  return pickLapse(step.lapse, candidates(glance.lines, turn), level.style) ?? soundMove(moves, level.style)
}
