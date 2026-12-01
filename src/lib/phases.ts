// Accuracy by phase of the game: how well you open, play the middlegame and finish. Where each phase starts is worked
// out as Lichess does (scalachess's Divider, MIT), so a game's phases are the same here and there.
import { Chess } from 'chess.js'
import { accuracyOf, type ReviewedPosition } from './classify'
import { winPercent, type Color } from './evaluation'
import type { SharedGame } from './share'
import type { MoveNode } from './tree'

export type Phase = 'opening' | 'middlegame' | 'endgame'
export const PHASES: Phase[] = ['opening', 'middlegame', 'endgame']

/** The middlegame starts at ten pieces (not pawns or kings), or sooner (middlegame()); the endgame at six. */
const MIDDLEGAME_PIECES = 10
const ENDGAME_PIECES = 6
/** A side with fewer men than this on its first rank has its pieces out. */
const HOME_MEN = 4
/** How much the two sides' men are in among each other, over every 2×2 block of squares, for a middlegame. */
const MIXED = 150

const pieces = (fen: string) => (fen.split(' ')[0].match(/[nbrqNBRQ]/g) ?? []).length

/** What a 2×2 block adds to how mixed the board is, by the men in it (`y`: its lower rank). */
function mixed(y: number, white: number, black: number): number {
  switch (`${white}${black}`) {
    case '01':
      return 1 + y
    case '02':
      return y < 6 ? 8 - y : 0
    case '03':
    case '04':
      return y < 7 ? 10 - y : 0
    case '10':
      return 9 - y
    case '11':
      return 5 + Math.abs(4 - y)
    case '12':
      return 11 - y
    case '13':
      return 12 - y
    case '20':
      return y > 2 ? y : 0
    case '21':
      return 3 + y
    case '22':
      return 7
    case '30':
    case '40':
      return y > 1 ? 2 + y : 0
    case '31':
      return 4 + y
    default:
      return 0
  }
}

/** The position is out of the opening: pieces traded, a first rank emptied, or the sides in among each other. */
function middlegame(fen: string): boolean {
  if (pieces(fen) <= MIDDLEGAME_PIECES) return true
  // Rank 1 first; 1 for a white man, -1 for a black one.
  const ranks = fen
    .split(' ')[0]
    .split('/')
    .reverse()
    .map((rank) => [...rank].flatMap((c) => (c >= '1' && c <= '8' ? Array<number>(Number(c)).fill(0) : [c < 'a' ? 1 : -1])))
  const men = (squares: number[], side: number) => squares.filter((s) => s === side).length
  if (men(ranks[0], 1) < HOME_MEN || men(ranks[7], -1) < HOME_MEN) return true
  let total = 0
  for (let y = 0; y < 7; y++)
    for (let x = 0; x < 7; x++) {
      const block = [ranks[y][x], ranks[y][x + 1], ranks[y + 1][x], ranks[y + 1][x + 1]]
      total += mixed(y + 1, men(block, 1), men(block, -1))
    }
  return total > MIXED
}

/** Each position's phase, in order. Once a phase has started, no position goes back to an earlier one. */
export function phasesOf(fens: string[]): Phase[] {
  let phase: Phase = 'opening'
  return fens.map((fen) => {
    if (phase === 'opening' && middlegame(fen)) phase = 'middlegame'
    if (phase === 'middlegame' && pieces(fen) <= ENDGAME_PIECES) phase = 'endgame'
    return phase
  })
}

/** Each side's accuracy in a phase: its part of the game's accuracy, so the two fit. A move is in the phase of the
 * position it led to. Null when there's none. */
const accuracyIn = (phase: Phase, phases: Phase[], wins: number[], firstMover: Color) => accuracyOf(wins, firstMover, (i) => phases[i + 1] === phase)

const moverOf = (fen: string): Color => (fen.split(' ')[1] === 'b' ? 'black' : 'white')

/** Both sides' accuracy in each phase the game reached, in order. Empty while the review isn't whole. */
export function accuracyByPhase(line: MoveNode[], evals: Record<string, ReviewedPosition>): { phase: Phase; accuracy: Record<Color, number | null> }[] {
  if (line.some((n) => !evals[n.fen])) return []
  const phases = phasesOf(line.map((n) => n.fen))
  const wins = line.map((n) => winPercent(evals[n.fen].score))
  return PHASES.filter((phase) => phases.includes(phase, 1)).map((phase) => ({ phase, accuracy: accuracyIn(phase, phases, wins, moverOf(line[0].fen)) }))
}

// Replaying a game is the slow part, and a decoded game stays the same object: each side's phases are read once.
const read = new WeakMap<SharedGame, Partial<Record<Color, Record<Phase, number | null>>>>()

/** Your accuracy in each phase of a saved review, as its report has it; null for a phase you had no move in. */
export function gamePhases(game: SharedGame, color: Color): Record<Phase, number | null> {
  const known = read.get(game)?.[color]
  if (known) return known
  const out: Record<Phase, number | null> = { opening: null, middlegame: null, endgame: null }
  read.set(game, { ...read.get(game), [color]: out })
  const scores = game.review?.scores
  if (!scores || scores.length < game.moves.length + 1) return out
  const chess = new Chess(game.startFen)
  const fens = [chess.fen()]
  for (const uci of game.moves) {
    try {
      chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    } catch {
      break
    }
    fens.push(chess.fen())
  }
  const phases = phasesOf(fens)
  const wins = fens.map((_, i) => winPercent(scores[i]))
  for (const phase of PHASES) out[phase] = accuracyIn(phase, phases, wins, moverOf(fens[0]))[color]
  return out
}

/** Accuracy in each phase over several games: the average of theirs, as your accuracy over them is; null for a phase
 * none of them reached. */
export function phaseAccuracy(games: { game: SharedGame; color: Color }[]): Record<Phase, number | null> {
  const mean = (phase: Phase) => {
    const reached = games.flatMap(({ game, color }) => gamePhases(game, color)[phase] ?? [])
    return reached.length ? reached.reduce((a, x) => a + x, 0) / reached.length : null
  }
  return { opening: mean('opening'), middlegame: mean('middlegame'), endgame: mean('endgame') }
}

/** Games a phase must be reached in, and reviewed games in all, before Home names your weakest phase. */
export const WEAKEST_MIN_GAMES = 3
export const WEAKEST_MIN_REVIEWED = 5

/**
 * Your weakest phase over several reviewed games, or null until there's enough to say: five games, and only
 * phases reached in three of them count (a single endgame proves nothing), at least two of them.
 */
export function weakestPhase(games: { game: SharedGame; color: Color }[]): { phase: Phase; accuracy: number } | null {
  if (games.length < WEAKEST_MIN_REVIEWED) return null
  const reached: Record<Phase, number> = { opening: 0, middlegame: 0, endgame: 0 }
  for (const { game, color } of games) {
    const accuracy = gamePhases(game, color)
    for (const p of PHASES) if (accuracy[p] !== null) reached[p]++
  }
  const accuracy = phaseAccuracy(games)
  const counted = PHASES.filter((p) => reached[p] >= WEAKEST_MIN_GAMES && accuracy[p] != null)
  if (counted.length < 2) return null
  const phase = counted.reduce((a, b) => (accuracy[a]! <= accuracy[b]! ? a : b))
  return { phase, accuracy: accuracy[phase]! }
}
