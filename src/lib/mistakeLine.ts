// Your mistakes as puzzles: a missed mate is played out to the mate, a missed tactic to the piece it wins, an endgame for as
// long as one move alone keeps it. The replies are the engine's best.
import { Chess, type PieceSymbol } from 'chess.js'
import { allowedWords, endgameGoal, whatItAllowed, whyItKeeps, type EndgameGoal } from './endgame'
import type { Color } from './evaluation'
import { tacticTheme } from './mistakeTheme'
import { tellLine, tellsPin } from './mistakeTold'
import type { Score } from './uci'

/** 'none': played out by the engine it wins nothing plain after all, so it's no puzzle. */
export type LineKind = 'mate' | 'tactic' | 'endgame' | 'none'

export interface LinePlan {
  kind: LineKind
  /** From the mistake's position: your moves and the replies (the engine's line). */
  moves: string[]
  /** 'mate': your moves to the mate. */
  mateIn?: number
  /** 'tactic': what the line wins, said as the goal ("the queen", "a knight", "material"). */
  wins?: string
  /** 'tactic': how much, in pawns, once they've had their say. */
  gain?: number
  /** 'tactic': what the engine sees after the last move, up to three more. */
  rest?: string[]
  /** 'endgame': what there was to keep, what your move allowed, and what the right one does. */
  goal?: EndgameGoal
  allowed?: string
  why?: string
  /** What it's called, said once it's over: "Mate in 2", "Fork"; empty for a tactic without a name. */
  theme: string
  /** The best line's score, White POV. */
  score: Score
}

/** A missed mate up to this many moves always makes a puzzle; a longer one only when it's clear. */
const MAX_MATE = 5
const MAX_CLEAR_MATE = 25
/** A tactic is played out over at most this many of your moves, to the piece it wins. */
export const MAX_TACTIC = 5
/** An endgame goes on for at most this many of your moves. */
export const MAX_ENDGAME = 5
/** What a tactic must win, in pawns, and keep. */
const MIN_GAIN = 2

const VALUES: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const NAMES: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

const toMove = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })

/** Mate for `color` in this many of its moves, if the score says so. */
export function mateFor(score: Score, color: Color): number | null {
  if (score.type !== 'mate' || score.value === 0) return null
  return score.value > 0 === (color === 'white') ? Math.abs(score.value) : null
}

/**
 * The mate you missed, in moves, if it makes a puzzle. A long one has to be clear: they've only a king and pawns left, or
 * every move of yours is a check.
 */
export function clearMate(fen: string, score: Score, color: Color, pv: string[]): number | null {
  const mate = mateFor(score, color)
  if (!mate || mate <= MAX_MATE) return mate
  if (mate > MAX_CLEAR_MATE) return null
  const [board] = fen.split(' ')
  if (!(color === 'white' ? /[nbrq]/ : /[NBRQ]/).test(board)) return mate
  if (pv.length < 2 * mate - 1) return null
  const chess = new Chess(fen)
  return pv.every((uci, i) => {
    chess.move(toMove(uci))
    return i % 2 === 1 || chess.inCheck()
  })
    ? mate
    : null
}

/** Your material lead over the start after each ply of a line (index 0 = after the first move); stops at an illegal move. */
function balances(fen: string, color: Color, pv: string[]): { balance: number[]; taken: PieceSymbol[][]; lost: PieceSymbol[][] } {
  const chess = new Chess(fen)
  const balance: number[] = []
  const taken: PieceSymbol[][] = []
  const lost: PieceSymbol[][] = []
  let lead = 0
  let mine: PieceSymbol[] = []
  let theirs: PieceSymbol[] = []
  for (const uci of pv) {
    let move
    try {
      move = chess.move(toMove(uci))
    } catch {
      break
    }
    const yours = (move.color === 'w') === (color === 'white')
    const worth = (move.captured ? VALUES[move.captured] : 0) + (move.promotion ? VALUES[move.promotion] - 1 : 0)
    lead += yours ? worth : -worth
    if (yours && move.captured) mine = [...mine, move.captured]
    if (!yours && move.captured) theirs = [...theirs, move.captured]
    balance.push(lead)
    taken.push(mine)
    lost.push(theirs)
  }
  return { balance, taken, lost }
}

/** What's left on either side once like has gone for like (a bishop and a knight count as alike). */
export function cancel(a: PieceSymbol[], b: PieceSymbol[]): [PieceSymbol[], PieceSymbol[]] {
  const [mine, theirs] = [[...a], [...b]]
  const alike = [(x: PieceSymbol, y: PieceSymbol) => x === y, (x: PieceSymbol, y: PieceSymbol) => 'bn'.includes(x) && 'bn'.includes(y)]
  for (const same of alike)
    for (const x of [...mine]) {
      const k = theirs.findIndex((y) => same(x, y))
      if (k < 0) continue
      theirs.splice(k, 1)
      mine.splice(mine.indexOf(x), 1)
    }
  return [mine, theirs]
}

/** "the queen", "a rook", "two pawns": what's won once like has gone for like, or "material" when it has no name. */
function winsWords(taken: PieceSymbol[], lost: PieceSymbol[]): string {
  const [got, gave] = cancel(taken, lost)
  const top = [...got].sort((a, b) => VALUES[b] - VALUES[a])[0]
  if (!top) return 'material'
  if (top === 'p') return gave.length || got.length < 2 ? 'material' : got.length === 2 ? 'two pawns' : got.length === 3 ? 'three pawns' : 'material'
  if (top === 'r' && gave.some((p) => 'bn'.includes(p))) return 'the exchange'
  return top === 'q' ? 'the queen' : `a ${NAMES[top]}`
}

/**
 * Where a tactic ends: the first of your moves (an even index of `pv`) after which you're `MIN_GAIN` up on the start
 * and stay so for the next three plies of the line. -1 when there's none within `MAX_TACTIC` of your moves.
 */
export function tacticEnd(fen: string, color: Color, pv: string[]): { end: number; gain: number; taken: PieceSymbol[]; lost: PieceSymbol[] } {
  const { balance, taken, lost } = balances(fen, color, pv)
  for (let i = 0; i < Math.min(balance.length, MAX_TACTIC * 2); i += 2) {
    const after = balance.slice(i, i + 4)
    const gain = Math.min(...after)
    if (gain >= MIN_GAIN) return { end: i, gain, taken: taken[Math.min(i + 3, taken.length - 1)], lost: lost[Math.min(i + 3, lost.length - 1)] }
  }
  return { end: -1, gain: 0, taken: [], lost: [] }
}

/** The puzzle a mistake makes, from the engine's best line at its position (White-POV score and PV). */
export function planFrom(fen: string, color: Color, { score, pv }: { score: Score; pv: string[] }): LinePlan {
  const mate = clearMate(fen, score, color, pv)
  if (mate) return { kind: 'mate', moves: pv.slice(0, 2 * mate - 1), mateIn: mate, theme: `Mate in ${mate}`, score }
  const { end, gain, taken, lost } = tacticEnd(fen, color, pv)
  if (end < 0) return { kind: 'none', moves: [], theme: '', score }
  const moves = pv.slice(0, end + 1)
  const theme = tacticTheme(fen, moves)
  // A pin is only called one when the telling shows it.
  return { kind: 'tactic', moves, wins: winsWords(taken, lost), gain, rest: pv.slice(end + 1, end + 4), theme: theme === 'Pin' && !tellsPin(tellLine(fen, moves)) ? '' : theme, score }
}

/** The endgame puzzle a mistake makes: `second` is the next best move, `after` the engine's line once yours is played. */
export function endgamePlan(fen: string, color: Color, best: { score: Score; pv: string[]; second?: Score }, played: string, after: { score: Score; pv: string[] }): LinePlan {
  const goal = endgameGoal(fen, color, best.score, best.second, after.score)
  if (!goal) return { kind: 'none', moves: [], theme: '', score: best.score }
  const allowed = whatItAllowed(goal, fen, played, after.pv, after.score)
  return { kind: 'endgame', moves: best.pv.slice(0, 1), goal, allowed: allowedWords(goal, allowed), why: whyItKeeps(goal, fen, best.pv, allowed, best.score), theme: goal === 'win' ? 'Keep the win' : 'Hold the draw', score: best.score }
}

/** The goal, in a few words. */
export function lineGoal(plan: LinePlan): string {
  if (plan.kind === 'mate') return `Mate in ${plan.mateIn}`
  if (plan.kind === 'endgame') return plan.goal === 'win' ? 'Keep the win' : 'Hold the draw'
  return `Win ${plan.wins}`
}

/** "1. Qxf7+ Kxf7 2. Ng5+": a line in numbered SAN from a position. */
export function lineSan(fen: string, moves: string[]): string {
  const chess = new Chess(fen)
  const parts: string[] = []
  for (const uci of moves) {
    const n = chess.moveNumber()
    const white = chess.turn() === 'w'
    let san: string
    try {
      san = chess.move(toMove(uci)).san
    } catch {
      break
    }
    if (white) parts.push(`${n}. ${san}`)
    else parts.push(parts.length ? san : `${n}… ${san}`)
  }
  return parts.join(' ')
}

const CACHE_KEY = 'rookahead.mistakeLines.v7'
const CACHE_SIZE = 300

/** Plans already worked out, by mistake id (on this device only: the engine can always make them again). */
function readCache(): Record<string, LinePlan> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}')
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, LinePlan>) : {}
  } catch {
    return {}
  }
}

export const cachedPlan = (id: string): LinePlan | undefined => readCache()[id]

/** The ones the engine turned down, by mistake id. */
export const turnedDown = () => new Set(Object.entries(readCache()).flatMap(([id, plan]) => (plan.kind === 'none' ? [id] : [])))

function savePlan(id: string, plan: LinePlan) {
  try {
    const all = { ...readCache(), [id]: plan }
    const ids = Object.keys(all)
    for (const old of ids.slice(0, Math.max(0, ids.length - CACHE_SIZE))) delete all[old]
    localStorage.setItem(CACHE_KEY, JSON.stringify(all))
  } catch {
    // Storage full or blocked: worked out again next time.
  }
}

/** Searches a line's position (White-POV score and PV), or null when the search was dropped. */
export type LineSearch = (
  fen: string,
  opts: { depth: number; movetime?: number; fresh?: boolean; multiPv?: number; signal?: AbortSignal },
) => Promise<{ score: Score; pv: string[]; depth: number; second?: Score } | null>

/** Deep enough to trust a plan with (and keep it); a search stopped sooner is used once, not saved. */
const TRUSTED_DEPTH = 14

/** The puzzle for a mistake: from the cache, or from a search of its position. Null when the search was dropped. */
export async function planMistake(m: { id: string; fen: string; color: Color; type: string; played: string }, search: LineSearch, signal?: AbortSignal): Promise<LinePlan | null> {
  const saved = cachedPlan(m.id)
  if (saved) return saved
  const endgame = m.type === 'endgame'
  const found = await search(m.fen, { depth: 22, movetime: 2500, multiPv: endgame ? 2 : 1, signal })
  if (!found || signal?.aborted) return null
  let plan = planFrom(m.fen, m.color, found)
  // A long line in an endgame can win pawns on the way and still be a draw: what there was to keep comes first.
  if (endgame && plan.kind !== 'mate') {
    const chess = new Chess(m.fen)
    chess.move(toMove(m.played))
    const after = chess.isDraw() ? { score: { type: 'cp', value: 0 } as Score, pv: [] } : await search(chess.fen(), { depth: 20, movetime: 1500, signal })
    if (!after || signal?.aborted) return null
    const kept = endgamePlan(m.fen, m.color, found, m.played, after)
    if (kept.kind !== 'none') plan = kept
  }
  if (found.depth >= TRUSTED_DEPTH) savePlan(m.id, plan)
  return plan
}
