import { Chess, type PieceSymbol, type Square } from 'chess.js'
import { forkTargets, sacrifice } from './explain'
import { ALL, attackersOf, attacksFrom, boardOf, fileOf, loose, NAMES, other, pins, rankOf, relRank, rowOf, VALUES, type Board, type Side } from './ideas'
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

/** Still the opening. */
const early = (fen: string) => (Number(fen.split(' ')[5]) || 1) <= 12

/** Plays one move, or null when it can't be played. */
function played(fen: string, uci: string) {
  const chess = new Chess(fen)
  try {
    return { chess, m: chess.move(uciToMove(uci)) }
  } catch {
    return null
  }
}

/**
 * A move that gets in the way of the player's own guard (4…Bd6, with the queen behind it guarding d5), when the other
 * side's best answer takes what's left. Blocking alone is no mistake: in many lines it's the best move there is.
 */
export function blocksGuard(fen: string, uci: string, reply?: string): { by: PieceSymbol; guard: PieceSymbol; left: PieceSymbol; at: Square } | null {
  const p = played(fen, uci)
  if (!p || !reply || p.m.captured || p.chess.inCheck()) return null
  const { m } = p
  const at = reply.slice(2, 4) as Square
  const before = boardOf(fen)
  const after = boardOf(p.chess.fen())
  if (at === m.to || after[at]?.color !== m.color || after[at]!.type === 'k' || attackersOf(after, at, m.color).length) return null
  const guard = attackersOf(before, at, m.color).find((s) => s !== m.from && attacksFrom(before, s).includes(m.to))
  return guard ? { by: m.piece, guard: before[guard]!.type, left: after[at]!.type, at } : null
}

/** Where a piece could go next without being lost there. */
const safeFrom = (b: Board, sq: Square) =>
  attacksFrom(b, sq).filter((t) => {
    if (b[t]?.color === b[sq]!.color) return false
    const next = { ...b, [t]: b[sq] }
    delete next[sq]
    return !loose(next, t)
  }).length

/** A knight that a pawn can chase from where it went, with hardly a square to go to, when another square gave it more room. */
export function shortOfSquares(fen: string, uci: string, best?: string): { at: Square; better: Square } | null {
  const p = played(fen, uci)
  if (!p || !best || p.m.piece !== 'n' || best.slice(0, 2) !== p.m.from || p.chess.inCheck()) return null
  const other = played(fen, best)
  if (!other || other.m.captured || p.m.captured) return null
  const kicked = p.chess.moves({ verbose: true }).some((k) => {
    if (k.piece !== 'p' || k.captured) return false
    const b = boardOf(k.after)
    return attacksFrom(b, k.to).includes(p.m.to) && !loose(b, k.to)
  })
  const [here, there] = [safeFrom(boardOf(p.chess.fen()), p.m.to), safeFrom(boardOf(other.chess.fen()), other.m.to)]
  return kicked && here <= 2 && there >= here + 2 ? { at: p.m.to, better: other.m.to } : null
}

/**
 * The piece that moved away from an attack didn't have to: in the best line it's left there to be taken, and the next
 * move forks two pieces and wins one back. `best` is that line, from before the move.
 */
export function letItGo(fen: string, uci: string, best: string[]): { piece: PieceSymbol; from: Square; by: PieceSymbol; to: Square; hits: { piece: PieceSymbol; square: Square }[] } | null {
  const from = uci.slice(0, 2) as Square
  const [first, take, fork, , wins] = best
  if (!wins || first.slice(0, 2) === from || take.slice(2, 4) !== from) return null
  const chess = new Chess(fen)
  const piece = chess.get(from)?.type
  if (!piece || piece === 'p' || piece === 'k') return null
  try {
    chess.move(uciToMove(first))
    chess.move(uciToMove(take))
    const m = chess.move(uciToMove(fork))
    const hits = forkTargets(chess.fen(), m.to).filter((h) => h.piece !== 'p').slice(0, 2)
    return hits.length === 2 && !m.captured && wins.slice(0, 2) === m.to && hits.some((h) => h.square === wins.slice(2, 4)) ? { piece, from, by: m.piece, to: m.to, hits } : null
  } catch {
    return null
  }
}

/** A move that hits two pieces standing in a row, with nobody guarding either: only one can be saved. */
export function inARow(fen: string, uci: string): { by: PieceSymbol; to: Square; front: { piece: PieceSymbol; square: Square }; back: { piece: PieceSymbol; square: Square } } | null {
  const p = played(fen, uci)
  if (!p || p.m.captured || p.chess.inCheck()) return null
  const row = rowOf(boardOf(p.chess.fen()), p.m.to)
  const b = boardOf(p.chess.fen())
  return row && { by: p.m.piece, to: p.m.to, front: { piece: b[row[0]]!.type, square: row[0] }, back: { piece: b[row[1]]!.type, square: row[1] } }
}

/** A bishop that newly eyes the pawn in front of where the other king castles, or has castled: a target for an attack. */
export function aimsAtCastle(fen: string, uci: string): { pawn: Square; castled: boolean } | null {
  const p = played(fen, uci)
  if (!p || p.m.piece !== 'b' || p.m.captured || p.chess.inCheck()) return null
  const them = other(p.m.color)
  const after = boardOf(p.chess.fen())
  const back = them === 'w' ? 1 : 8
  const pawn = `h${them === 'w' ? 2 : 7}` as Square
  if (after[pawn]?.type !== 'p' || after[pawn]!.color !== them || loose(after, p.m.to)) return null
  if (!attacksFrom(after, p.m.to).includes(pawn) || attacksFrom(boardOf(fen), p.m.from).includes(pawn)) return null
  const k = kingOf(after, them)
  if (k === `g${back}`) return { pawn, castled: true }
  return k === `e${back}` && p.chess.fen().split(' ')[2].includes(them === 'w' ? 'K' : 'k') ? { pawn, castled: false } : null
}

/**
 * The right piece on the wrong square: from the better one it guards something of its own that their answer attacks, and
 * from here nobody does (8…Nf6, when …Ne7 kept an eye on c6).
 */
export function guardsFromThere(fen: string, uci: string, best?: string, reply?: string): { piece: PieceSymbol; better: Square; at: Square; left: PieceSymbol; by: PieceSymbol; to: Square } | null {
  const p = played(fen, uci)
  if (!p || !best || !reply || p.m.captured || p.m.piece === 'p' || p.m.piece === 'k' || best.slice(0, 2) !== p.m.from) return null
  const b = played(fen, best)
  const r = played(p.chess.fen(), reply)
  if (!b || !r || b.m.captured || r.m.captured || r.chess.inCheck()) return null
  const [here, there, now] = [boardOf(p.chess.fen()), boardOf(b.chess.fen()), boardOf(r.chess.fen())]
  const before = attacksFrom(here, r.m.from)
  const [at] = attacksFrom(now, r.m.to)
    .filter((s) => s !== p.m.to && now[s]?.color === p.m.color && now[s]!.type !== 'k' && !before.includes(s) && !attackersOf(now, s, p.m.color).length && attackersOf(there, s, p.m.color).includes(b.m.to))
    .sort((x, y) => VALUES[now[y]!.type] - VALUES[now[x]!.type])
  return at ? { piece: p.m.piece, better: b.m.to, at, left: now[at]!.type, by: r.m.piece, to: r.m.to } : null
}

/** Pawns up or down for `c`, or null when anything else is missing on one side only. */
function pawnsUp(b: Board, c: Side): number | null {
  const count = (t: PieceSymbol, side: Side) => ALL.filter((s) => b[s]?.type === t && b[s]!.color === side).length
  return (['n', 'b', 'r', 'q'] as const).every((t) => count(t, 'w') === count(t, 'b')) ? count('p', c) - count('p', other(c)) : null
}

/** A gambit: a pawn put where theirs can take it, by a side already a pawn down, with a piece at home that comes out by taking back (3.c3). */
export function gambit(fen: string, uci: string): { at: Square; piece: PieceSymbol } | null {
  const p = played(fen, uci)
  if (!p || !early(fen) || p.m.piece !== 'p' || p.m.captured || p.chess.inCheck()) return null
  const { to, color } = p.m
  const b = boardOf(p.chess.fen())
  const down = pawnsUp(b, color)
  if (down === null || down >= 0 || !attackersOf(b, to, other(color)).some((s) => b[s]!.type === 'p')) return null
  const out = attackersOf(b, to, color).find((s) => (b[s]!.type === 'n' || b[s]!.type === 'b') && relRank(s, color) === 0)
  return out ? { at: to, piece: b[out]!.type } : null
}

/** What a gambit buys: a pawn or two down, with the third piece coming out and two more out than theirs. Said once: there's only one third piece. */
export function piecesFirst(fen: string, uci: string): { pawns: number } | null {
  const p = played(fen, uci)
  if (!p || !early(fen) || (p.m.piece !== 'n' && p.m.piece !== 'b') || p.m.captured || p.chess.inCheck()) return null
  const c = p.m.color
  const b = boardOf(p.chess.fen())
  const down = pawnsUp(b, c)
  return down !== null && down < 0 && down >= -2 && asleep(b, c) === 1 && asleep(boardOf(fen), c) === 2 && asleep(b, other(c)) >= 3 ? { pawns: -down } : null
}

/** A knight that goes after a bishop, or the other way round, guarded on both sides: an offer to trade. */
export function offersTrade(fen: string, uci: string): { mine: PieceSymbol; theirs: PieceSymbol; at: Square } | null {
  const p = played(fen, uci)
  if (!p || p.m.piece !== 'n' || p.m.captured || p.chess.inCheck()) return null
  const b = boardOf(p.chess.fen())
  if (loose(b, p.m.to)) return null
  const before = boardOf(fen)
  const at = attacksFrom(b, p.m.to).find((s) => b[s]?.type === 'b' && b[s]!.color !== p.m.color && !loose(b, s) && !attackersOf(before, s, p.m.color).length)
  return at ? { mine: 'n', theirs: 'b', at } : null
}

/** The queen leaves the back rank, so a rook can slide to the open or half-open file she stood on (8.Qe2, for Rd1). */
export function roomForRook(fen: string, uci: string): { rook: Square; to: Square; open: boolean } | null {
  const p = played(fen, uci)
  if (!p || p.m.piece !== 'q' || p.m.captured || relRank(p.m.from, p.m.color) !== 0 || relRank(p.m.to, p.m.color) === 0 || p.chess.inCheck()) return null
  const { from, to, color } = p.m
  const b = boardOf(p.chess.fen())
  const file = ALL.filter((s) => s[0] === from[0] && b[s])
  if (file.some((s) => b[s]!.type === 'p' && b[s]!.color === color) || loose(b, to)) return null
  const rook = attackersOf(b, from, color).find((s) => b[s]!.type === 'r' && s[1] === from[1])
  return rook ? { rook, to: from, open: !file.some((s) => b[s]!.type === 'p') } : null
}

/** One pawn step that does two jobs: it guards a piece they were hitting, and opens the line for another (15.d6). */
export function busyPawn(fen: string, uci: string): { guards: { piece: PieceSymbol; square: Square }; opens: { piece: PieceSymbol; square: Square; onto: Square }; boxes: boolean } | null {
  const p = played(fen, uci)
  if (!p || p.m.piece !== 'p' || p.m.captured || p.m.promotion || p.chess.inCheck()) return null
  const { to, color } = p.m
  const them = other(color)
  const [before, b] = [boardOf(fen), boardOf(p.chess.fen())]
  const own = (s: Square) => b[s]?.color === color && b[s]!.type !== 'p' && b[s]!.type !== 'k'
  const guards = attacksFrom(b, to).find((s) => own(s) && attackersOf(before, s, them).length && !attackersOf(before, s, color).length)
  if (!guards) return null
  for (const s of ALL.filter((x) => own(x) && x !== guards && 'brq'.includes(b[x]!.type))) {
    const had = attacksFrom(before, s)
    const onto = attacksFrom(b, s).find((t) => !had.includes(t) && b[t]?.color === them && b[t]!.type !== 'k')
    if (!onto) continue
    const king = kingOf(b, them)
    return { guards: { piece: b[guards]!.type, square: guards }, opens: { piece: b[s]!.type, square: s, onto }, boxes: Boolean(king && attacksFrom(b, guards).some((t) => !b[t] && steps(t, king) === 1)) }
  }
  return null
}

/** An attack on a piece that a pawn answers by hitting the queen that came, and maybe another piece with her (16.Qa4 b5). */
export function pawnHitsBack(fen: string, uci: string, reply?: string): { at: Square; also: { piece: PieceSymbol; square: Square } | null } | null {
  const p = played(fen, uci)
  const r = p && reply ? played(p.chess.fen(), reply) : null
  if (!p || !r || p.m.piece !== 'q' || r.m.piece !== 'p' || r.m.captured) return null
  const b = boardOf(r.chess.fen())
  const hits = attacksFrom(b, r.m.to)
  if (!hits.includes(p.m.to)) return null
  const also = hits.find((s) => s !== p.m.to && b[s]?.color === p.m.color && b[s]!.type !== 'p')
  return { at: r.m.to, also: also ? { piece: b[also]!.type, square: also } : null }
}

/** A check that forks was there, and something quieter was played: the lesson is to look at the checks first. `back`: played was taking back. */
export function missedCheck(fen: string, uci: string, best?: string, previous?: string): { piece: PieceSymbol; to: Square; hits: { piece: PieceSymbol; square: Square }[]; back: boolean; gift: boolean } | null {
  const p = played(fen, uci)
  const b = best ? played(fen, best) : null
  if (!p || !b || !b.chess.inCheck() || p.chess.inCheck() || b.m.piece === 'k' || b.m.piece === 'p') return null
  const hits = forkTargets(b.chess.fen(), b.m.to).slice(0, 2)
  if (hits.length < 2 || hits[0].piece !== 'k' || hits[1].piece === 'p') return null
  return { piece: b.m.piece, to: b.m.to, hits, back: Boolean(p.m.captured && previous?.slice(2, 4) === p.m.to), gift: Boolean(sacrifice(fen, best!)) }
}

/** A pawn step that makes room for the bishop on the long diagonal, and what it would aim at from there (4.b3, for Bb2 and e5). */
export function longDiagonal(fen: string, uci: string): { bishop: Square; target: PieceSymbol; at: Square } | null {
  const p = played(fen, uci)
  if (!p || !early(fen) || p.m.piece !== 'p' || p.m.captured || p.chess.inCheck()) return null
  const { from, color } = p.m
  if (relRank(from, color) !== 1 || !'bg'.includes(from[0])) return null
  const b = boardOf(p.chess.fen())
  const home = `${from[0] === 'b' ? 'c' : 'f'}${from[1] === '2' ? 1 : 8}` as Square
  if (b[home]?.type !== 'b' || b[home]!.color !== color) return null
  const next = { ...b, [from]: b[home] }
  delete next[home]
  if (loose(next, from)) return null
  const [at] = attacksFrom(next, from).filter((s) => next[s] && next[s]!.color !== color && next[s]!.type !== 'k')
  return at ? { bishop: from, target: next[at]!.type, at } : null
}

/** A queen with work to do where she lands: something nobody guards to hit, or plenty of squares. */
export function activeQueen(fen: string, uci: string): boolean {
  const p = played(fen, uci)
  if (!p || p.m.piece !== 'q') return false
  const b = boardOf(p.chess.fen())
  const sees = attacksFrom(b, p.m.to)
  return !loose(b, p.m.to) && (sees.filter((s) => b[s]?.color !== p.m.color).length >= 10 || sees.some((s) => b[s] && b[s]!.color !== p.m.color && b[s]!.type !== 'k' && !attackersOf(b, s, b[s]!.color).length))
}

/** A quiet pawn step that links up with another pawn: which one guards which. */
export function pawnChain(fen: string, uci: string): { guard: Square; front: Square } | null {
  const p = played(fen, uci)
  if (!p || p.m.piece !== 'p' || p.m.captured || p.m.promotion || p.chess.inCheck()) return null
  const { from, to, color } = p.m
  const before = boardOf(fen)
  const b = boardOf(p.chess.fen())
  const pawnBehind = (on: Board, s: Square) => attackersOf(on, s, color).find((a) => on[a]!.type === 'p')
  const front = attacksFrom(b, to).find((s) => b[s]?.type === 'p' && b[s]!.color === color && relRank(s, color) >= 3 && !pawnBehind(before, s))
  if (front) return { guard: to, front }
  const guard = pawnBehind(b, to)
  return guard && relRank(to, color) >= 3 && !pawnBehind(before, from) ? { guard, front: to } : null
}

/** A pawn of `c` the other queen can simply take: nobody guards it. */
const queenBait = (b: Board, c: Side) => ALL.filter((s) => b[s]?.type === 'p' && b[s]!.color === c && !attackersOf(b, s, c).length && attackersOf(b, s, other(c)).some((a) => b[a]!.type === 'q'))
/** Knights and bishops still where they started. */
const asleep = (b: Board, c: Side) => ALL.filter((s) => b[s]?.color === c && relRank(s, c) === 0 && (b[s]!.type === 'n' || b[s]!.type === 'b')).length

/**
 * Early on, the other queen eyes a pawn and the player spends a move saving it, when the engine leaves it there and gets
 * on with the game. The way most people lose to a surprise opening.
 */
export function clingsToPawn(fen: string, uci: string, best?: string): Square | null {
  const p = played(fen, uci)
  const b = best && played(fen, best)
  if (!p || !b || !early(fen) || p.m.captured || b.m.captured) return null
  const me = p.m.color
  const after = boardOf(p.chess.fen())
  const left = queenBait(boardOf(b.chess.fen()), me)
  return queenBait(boardOf(fen), me).find((s) => left.includes(s) && (p.m.from === s || attackersOf(after, s, me).length > 0)) ?? null
}

/** The same moment, handled well: a pawn left for the other queen. */
export function leavesPawn(fen: string, uci: string): Square | null {
  const p = played(fen, uci)
  if (!p || !early(fen) || p.m.captured || p.chess.inCheck()) return null
  const left = queenBait(boardOf(p.chess.fen()), p.m.color)
  return queenBait(boardOf(fen), p.m.color).find((s) => left.includes(s)) ?? null
}

/** A queen off eating pawns early on, with most of her own side still at home. `eyes`: a piece nobody guards that she could take next. */
export function queenEats(fen: string, uci: string): { at: Square; eyes: { piece: PieceSymbol; square: Square } | null } | null {
  const p = played(fen, uci)
  if (!p || !early(fen) || p.m.piece !== 'q' || p.m.captured !== 'p' || p.chess.inCheck()) return null
  const b = boardOf(p.chess.fen())
  if (asleep(b, p.m.color) < 2) return null
  const next = attacksFrom(b, p.m.to)
    .filter((s) => b[s] && b[s]!.color !== p.m.color && b[s]!.type !== 'p' && b[s]!.type !== 'k' && !attackersOf(b, s, b[s]!.color).length)
    .sort((x, y) => VALUES[b[y]!.type] - VALUES[b[x]!.type])[0]
  return { at: p.m.to, eyes: next ? { piece: b[next]!.type, square: next } : null }
}

/** "the d6 pawn", or "the knight on c6". */
export const pieceAt = (type: PieceSymbol, at: Square) => (type === 'p' ? `the ${at} pawn` : `the ${NAMES[type]} on ${at}`)
