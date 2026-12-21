import { Chess, type PieceSymbol, type Square } from 'chess.js'
import { ALL, attackersOf, attacksFrom, boardOf, fileOf, loose, NAMES, other, pins, rankOf, relRank, VALUES, type Board, type Side } from './ideas'
import { uciToMove } from './tree'

// What a player means by a move that wins nothing yet: the piece it sends towards the king, the weak pawn it eyes, the
// pawn that can't take because of what stands behind it. For the coach line only. The rules come from a player going
// through their own games in words.

/** A piece that would take, but opens a line to something dearer when it does. */
export interface Shield {
  /** The piece that can't take, and whether it's held to the king (then it isn't even allowed to). */
  taker: Square
  takerType: PieceSymbol
  absolute: boolean
  /** What stands behind it, and the pieces that hit through it: the dearest first, two at most. */
  hits: { by: PieceSymbol; from: Square; target: PieceSymbol; at: Square }[]
}

/**
 * A move to a square a cheaper piece could take on, except that taking opens a line and costs more than it wins
 * (23.Rxe5, where …dxe5 leaves the queen behind the pawn to be taken). `reply` is the engine's answer: when that's to
 * take there after all, there's no such story.
 */
export function shield(fen: string, uci: string, reply?: string): Shield | null {
  const chess = new Chess(fen)
  let m
  try {
    m = chess.move(uciToMove(uci))
  } catch {
    return null
  }
  if (chess.inCheck() || m.promotion || reply?.slice(2, 4) === m.to) return null
  const them = other(m.color)
  const after = boardOf(chess.fen())
  const cheap = attackersOf(after, m.to, them).filter((s) => after[s]!.type !== 'k').sort((a, b) => VALUES[after[a]!.type] - VALUES[after[b]!.type])
  if (!cheap.length) return null
  const [taker] = cheap
  const type = after[taker]!.type
  // Two pawns that could take, or a taker worth more than the piece: another story.
  if (cheap.filter((s) => after[s]!.type === type).length > 1 || VALUES[type] > VALUES[m.piece]) return null
  const price = VALUES[m.piece] - (m.captured ? VALUES[m.captured] : 0)
  if (price < 1) return null
  try {
    chess.move({ from: taker, to: m.to })
  } catch {
    return { taker, takerType: type, absolute: true, hits: [] }
  }
  if (chess.inCheck()) return null
  const open = boardOf(chess.fen())
  const legal = chess.moves({ verbose: true })
  const hits = ALL.flatMap((s) =>
    open[s]?.color !== m.color || s === m.to
      ? []
      : attacksFrom(open, s)
          .filter((t) => open[t]?.color === them && t !== m.to && VALUES[open[t]!.type] >= 3 && !attacksFrom(after, s).includes(t) && legal.some((x) => x.from === s && x.to === t))
          .map((t) => ({ by: open[s]!.type, from: s, target: open[t]!.type, at: t, net: VALUES[open[t]!.type] - (attackersOf(open, t, them).length ? VALUES[open[s]!.type] : 0) })),
  )
    .filter((h) => h.net >= 1)
    .sort((a, b) => b.net - a.net)
  // The best of them has to be worth more than the piece; a second one only makes it worse.
  if (!hits.length || hits[0].net <= price) return null
  return { taker, takerType: type, absolute: false, hits: hits.filter((h, i) => hits.findIndex((x) => x.from === h.from) === i).slice(0, 2).map(({ by, from, target, at }) => ({ by, from, target, at })) }
}

const kingOf = (b: Board, c: Side) => ALL.find((s) => b[s]?.type === 'k' && b[s]!.color === c)
const steps = (a: Square, b: Square) => Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(rankOf(a) - rankOf(b)))

/** Where a king is, or where it's about to castle to. */
function kingWing(fen: string, b: Board, c: Side): { square: Square; wing: 'kingside' | 'queenside'; castled: boolean } | null {
  const k = kingOf(b, c)
  if (!k || relRank(k, c) > 1) return null
  if (fileOf(k) >= 5) return { square: k, wing: 'kingside', castled: true }
  if (fileOf(k) <= 2) return { square: k, wing: 'queenside', castled: true }
  const back = c === 'w' ? '1' : '8'
  // Only one side left to castle to, and nothing in the way there but perhaps one piece.
  const rights = fen.split(' ')[2]
  const short = rights.includes(c === 'w' ? 'K' : 'k') && ['f', 'g'].filter((f) => b[`${f}${back}` as Square]).length === 0
  const long = rights.includes(c === 'w' ? 'Q' : 'q') && ['b', 'c', 'd'].filter((f) => b[`${f}${back}` as Square]).length === 0
  if (short && !long) return { square: `g${back}` as Square, wing: 'kingside', castled: false }
  return null
}

/** A pawn beside the castled king that the move newly attacks, and only the king guards. */
export interface WeakPawn {
  pawn: Square
  /** A queen landing there would be mate. */
  mate: boolean
}

export function eyesKing(fen: string, uci: string): WeakPawn | null {
  const chess = new Chess(fen)
  let m
  try {
    m = chess.move(uciToMove(uci))
  } catch {
    return null
  }
  if (m.captured || m.piece === 'p' || m.piece === 'k' || chess.inCheck()) return null
  const them = other(m.color)
  const before = boardOf(fen)
  const after = boardOf(chess.fen())
  const home = kingWing(chess.fen(), after, them)
  if (!home?.castled || loose(after, m.to)) return null
  const pawn = attacksFrom(after, m.to).find((s) => {
    const x = after[s]
    if (!x || x.color !== them || x.type !== 'p' || steps(s, home.square) !== 1 || attacksFrom(before, m.from).includes(s)) return false
    const guards = attackersOf(after, s, them)
    return guards.length === 1 && guards[0] === home.square
  })
  if (!pawn) return null
  const queen = ALL.find((s) => after[s]?.type === 'q' && after[s]!.color === m.color)
  let mate = false
  if (queen && queen !== m.to) {
    const there = new Chess(chess.fen())
    there.remove(queen)
    there.remove(pawn)
    there.put({ type: 'q', color: m.color }, pawn)
    mate = there.isCheckmate()
  }
  return { pawn, mate }
}

/** A piece already pinned to its king and attacked, that the move attacks once more. */
export function pilesOnPin(fen: string, uci: string): Square | null {
  const chess = new Chess(fen)
  let m
  try {
    m = chess.move(uciToMove(uci))
  } catch {
    return null
  }
  if (chess.inCheck() || m.promotion) return null
  const before = boardOf(fen)
  const after = boardOf(chess.fen())
  if (loose(after, m.to)) return null
  const pin = pins(after).find(
    (p) =>
      after[p.pinner]!.color === m.color &&
      p.pinner !== m.to &&
      after[p.behind]!.type === 'k' &&
      !loose(after, p.pinner) &&
      attacksFrom(after, p.pinner).includes(p.pinned) &&
      attacksFrom(after, m.to).includes(p.pinned) &&
      !attacksFrom(before, m.from).includes(p.pinned),
  )
  return pin?.pinned ?? null
}

/** A knight on its way to the side where the other king is, or will be. `line` is the engine's best play after the move. */
export function headsForKing(fen: string, uci: string, line: string[]): { wing: 'kingside' | 'queenside'; castled: boolean; closer: boolean } | null {
  const chess = new Chess(fen)
  let m
  try {
    m = chess.move(uciToMove(uci))
  } catch {
    return null
  }
  const me = m.color
  const after = boardOf(chess.fen())
  if (m.piece !== 'n' || m.captured || chess.inCheck() || relRank(m.from, me) === 0 || loose(after, m.to)) return null
  const home = kingWing(chess.fen(), after, other(me))
  if (!home) return null
  // Where it ends up: the engine's next move or two may take it further.
  let end = m.to
  for (const i of [1, 3]) if (line[i]?.slice(0, 2) === end) end = line[i].slice(2, 4) as Square
  const aside = (s: Square) => Math.abs(fileOf(s) - fileOf(home.square))
  // Already on that side: it's an attack only once it's past its own third rank, where it may just be defending.
  const closer = home.wing === 'kingside' ? fileOf(m.from) >= 4 : fileOf(m.from) <= 3
  const far = closer ? 3 : 2
  return aside(end) <= 2 && relRank(end, me) >= far && steps(end, home.square) <= steps(m.from, home.square) && steps(end, home.square) + aside(end) < steps(m.from, home.square) + aside(m.from)
    ? { wing: home.wing, castled: home.castled, closer }
    : null
}

/** The next capture hits the queen with something cheaper: a pawn won, and time with it. `line` starts with the side's own move. */
export function winsTime(fen: string, line: string[]): Square | null {
  const chess = new Chess(fen)
  try {
    for (const u of line.slice(0, 2)) chess.move(uciToMove(u))
    if (!line[2]) return null
    const m = chess.move(uciToMove(line[2]))
    const b = boardOf(chess.fen())
    return m.captured && m.piece !== 'q' && attacksFrom(b, m.to).some((s) => b[s]?.type === 'q' && b[s]!.color !== m.color) ? m.to : null
  } catch {
    return null
  }
}

/** "the d6 pawn", or "the knight on c6". */
export const pieceAt = (type: PieceSymbol, at: Square) => (type === 'p' ? `the ${at} pawn` : `the ${NAMES[type]} on ${at}`)
