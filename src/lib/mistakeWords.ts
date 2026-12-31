// What the coach says around a puzzle from your own game: what your move did, where to look, and what you got out of it. Read
// from the position, and picked by the puzzle's id where there's more than one way to say it, so two puzzles rarely sound alike
// and one always sounds the same.
import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js'
import { allowedWords, whatItAllowed, type EndgameGoal } from './endgame'
import { attackersOf, attacksFrom, boardOf, NAMES, other, VALUES, type Board, type Side } from './ideas'
import { cancel, type LinePlan } from './mistakeLine'
import type { Score } from './uci'

const play = (chess: Chess, uci: string): Move | null => {
  try {
    return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  } catch {
    return null
  }
}
/** One of them, the same each time for the same puzzle. */
function pick(id: string, ways: string[]): string {
  const h = [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7)
  return ways[(h >>> 4) % ways.length]
}
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']
const number = (n: number) => NUMBERS[n] ?? String(n)
const list = (words: string[]) => (words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`)

interface Mistake {
  id: string
  fen: string
  played: string
  reply: string[]
  playedScore: Score
}

/** What you played and what came of it, before you look for better. */
export function storyLine(plan: LinePlan, m: Mistake): string {
  const move = play(new Chess(m.fen), m.played)
  if (!move) return ''
  const piece = NAMES[move.piece]
  const castled = move.isKingsideCastle() || move.isQueensideCastle()
  const it = castled ? 'Castling' : `Your ${piece} move`
  if (plan.allowed) return plan.allowed.replace(/^It(?='s| )/, it)
  const allowed = whatItAllowed('draw', m.fen, m.played, m.reply, m.playedScore)
  if (allowed.kind === 'material') return pick(m.id, [`${it} loses material instead.`, plan.kind === 'mate' ? `${it} loses material, with mate on the board.` : `${it} gives material away. You could have been the one taking.`, `${castled ? it : `That ${piece} move`} costs you material.`])
  if (allowed.kind !== 'plain' && allowed.kind !== 'pawn') return allowedWords('draw', allowed).replace(/^It(?='s| )/, it)
  const mate = plan.kind === 'mate'
  if (castled) return pick(m.id, ['You castled. Safe, but it was their king in trouble.', 'You castled. Your king could wait, this couldn’t.'].slice(mate ? 0 : 1))
  if (move.captured) {
    const x = NAMES[move.captured]
    return pick(m.id, mate ? [`You took the ${x}. The king was there too.`, `The ${x} was tempting. Mate was better.`, `You went for the ${x} and missed the king.`] : [`You took the ${x}. There was more to take.`, `The ${x} was tempting, but there was something bigger.`, `You went for the ${x} and missed the better prize.`])
  }
  if (move.san.includes('+')) {
    const best = plan.moves[0] && play(new Chess(m.fen), plan.moves[0])
    return best && best.san.includes('+') ? pick(m.id, ['Right idea, wrong check.', 'You gave a check, just not the one that hurts.']) : pick(m.id, ['The check felt good, but it led nowhere.', 'You gave a check, and they simply got out of it.'])
  }
  const b = boardOf(m.fen)
  if (move.piece !== 'p' && move.piece !== 'k' && attackersOf(b, move.from as Square, other(move.color as Side)).length) return pick(m.id, [`Your ${piece} was attacked, so you moved it. There was something better first.`, `You saved the ${piece}. You could have hit back instead.`])
  return pick(m.id, [
    `Your ${piece} move gave them time, and the chance was gone.`,
    `Nothing wrong with the ${piece} move, except it let them off the hook.`,
    `The ${piece} could wait. This couldn’t.`,
    `A quiet ${piece} move, and they could breathe again.`,
    `You moved the ${piece} and walked past something big.`,
  ])
}

/** The squares a king could step to if it were its move, the other side's pieces standing as they are. */
function wayOut(b: Board, side: Side): number {
  const king = (Object.keys(b) as Square[]).find((s) => b[s]?.type === 'k' && b[s]!.color === side)!
  const without = { ...b, [king]: undefined } as Board
  return attacksFrom(b, king).filter((s) => b[s]?.color !== side && !attackersOf(without, s, other(side)).length).length
}

/** Where to look, without giving it away: counted on the board, so it's about this position. */
export function tipLine(plan: LinePlan, id: string, fen: string): string {
  if (plan.kind === 'endgame')
    return plan.goal === 'win'
      ? pick(id, ['Only one move keeps it. Slow down here.', 'You’re winning, but only one move still does it.', 'It looks easy, and that’s the trap. One move keeps the win.'])
      : pick(id, ['You can’t win this one, and pushing loses it. One move holds.', 'A draw is the most there is here. One move gets it.', 'Don’t play for a win. One move holds, the rest lose.', 'It hangs by a thread. Find the one move that holds.'])
  const chess = new Chess(fen)
  const me = chess.turn() as Side
  const first = play(new Chess(fen), plan.moves[0])
  if (!first) return ''
  const all = chess.moves({ verbose: true })
  const checks = all.filter((m) => /[+#]/.test(m.san)).length
  const takes = all.filter((m) => m.captured && !m.san.includes('=')).length
  const checking = /[+#]/.test(first.san)
  const gives = VALUES[first.piece] > (first.captured ? VALUES[first.captured] : 0) && attackersOf(boardOf(first.after), first.to as Square, other(me)).length > 0
  if (plan.kind === 'mate') {
    const out = wayOut(boardOf(fen), other(me))
    const king = out ? `Their king has ${number(out)} ${out === 1 ? 'square' : 'squares'} to run to.` : 'Their king has nowhere to go.'
    if (!checking) return `${king} ${pick(id, ['It doesn’t start with a check.', 'Don’t rush the check. Something comes before it.'])}`
    if (checks === 1) return `${king} You have only one check, so see where it goes.`
    if (gives) return `${king} ${pick(id, ['Look at every check, even one that gives a piece away.', 'Don’t be afraid to give something up.'])}`
    return `${king} ${pick(id, [`You have ${number(checks)} checks. Try them all in your head.`, `Which of your ${number(checks)} checks leaves it stuck?`])}`
  }
  const b = boardOf(fen)
  const loose = [...new Set((Object.keys(b) as Square[]).filter((s) => b[s]?.color === other(me) && !/[pk]/.test(b[s]!.type) && !attackersOf(b, s, other(me)).length).map((s) => NAMES[b[s]!.type]))].slice(0, 2)
  const hanging = loose.length ? `Their ${list(loose)} ${loose.length > 1 ? 'have' : 'has'} no guard.` : ''
  if (checking) return [hanging, checks === 1 ? 'You have one check. Where does it lead?' : pick(id, [`You have ${number(checks)} checks here. One starts it.`, `Go through your ${number(checks)} checks first.`])].filter(Boolean).join(' ')
  if (first.captured) return [hanging, takes === 1 ? 'There’s only one thing to take. What comes after it?' : pick(id, [`You have ${number(takes)} captures here. One of them works.`, `Go through your ${number(takes)} captures. What can they take back with?`])].filter(Boolean).join(' ')
  return [hanging, pick(id, ['It’s not a check and not a capture.', 'The first move is a quiet one. What can you attack?', 'No need to take anything yet. Make a threat they can’t meet.'])].filter(Boolean).join(' ')
}

const IDEAS: Record<string, string> = {
  Fork: 'It can hit two things at once.',
  'Discovered attack': 'It’s standing in another piece’s way.',
  Pin: 'One of theirs is stuck to its place.',
  Skewer: 'Two of theirs stand on one line.',
}

/** Hint: which piece to move, and at the first move what the idea is. */
export function hintLine(plan: LinePlan, fen: string, uci: string, first: boolean): string {
  const piece = NAMES[new Chess(fen).get(uci.slice(0, 2) as Square)!.type]
  return `Your ${piece} has the move.${first && IDEAS[plan.theme] && plan.moves.length > 1 ? ` ${IDEAS[plan.theme]}` : ''}`
}

/** A try that doesn't do: what they answer, when it's plain to see. */
export function wrongLine(plan: LinePlan, id: string, fen: string, tried: string, answer: string | undefined): string {
  if (plan.kind === 'endgame') return plan.goal === 'win' ? 'That lets the win go. Look again.' : 'That loses. Look again.'
  const chess = new Chess(fen)
  const m = play(chess, tried)
  const r = m && answer ? play(chess, answer) : null
  if (r?.captured && r.captured !== 'p' && (VALUES[r.captured] > (m!.captured ? VALUES[m!.captured] : 0) || r.to !== m!.to)) return `They just take your ${NAMES[r.captured]}. Look again.`
  if (r && m!.san.includes('+') && r.piece === 'k' && !r.captured) return 'The king just steps away. Look again.'
  return pick(id + tried, ['There’s better. Look again.', 'That lets them off. Look again.', 'Not bad, but not enough. Look again.'])
}

/** Taking on a square for as long as it pays: the captures, from the side to move. */
function exchange(chess: Chess, on: Square): Move[] {
  const takes = chess.moves({ verbose: true }).filter((m) => m.to === on && m.captured)
  if (!takes.length) return []
  const m = takes.reduce((a, x) => (VALUES[x.piece] < VALUES[a.piece] ? x : a))
  chess.move(m)
  const rest = exchange(chess, on)
  chess.undo()
  const worth = [m, ...rest].reduce((sum, x, i) => sum + (i % 2 ? -1 : 1) * VALUES[x.captured!], 0)
  return worth > 0 ? [m, ...rest] : []
}

const ORDER: PieceSymbol[] = ['q', 'r', 'b', 'n', 'p']
/** "a rook and two pawns". */
function words(pieces: PieceSymbol[]): string {
  return list(
    ORDER.flatMap((t) => {
      const n = pieces.filter((p) => p === t).length
      return n ? [n > 1 ? `${number(n)} ${NAMES[t]}s` : `a ${NAMES[t]}`] : []
    }),
  )
}
const worth = (pieces: PieceSymbol[]) => pieces.reduce((n, p) => n + VALUES[p], 0)

const armyOf = (b: Board, side: Side) => (Object.keys(b) as Square[]).flatMap((s) => (b[s]?.color === side && b[s]!.type !== 'k' ? [b[s]!.type] : []))
/** How far ahead (or behind) a side is, in words, when it's plain: "a rook", "two pawns". */
function lead(b: Board, side: Side): { by: number; plain: string } {
  const [mine, theirs] = cancel(armyOf(b, side), armyOf(b, other(side)))
  const by = worth(mine) - worth(theirs)
  const more = by > 0 ? mine : theirs
  const less = by > 0 ? theirs : mine
  const exchange = more.join() === 'r' && less.length === 1 && 'bn'.includes(less[0])
  return { by, plain: exchange ? 'the exchange' : less.length || more.length > 2 ? '' : words(more) }
}

/** Where that leaves you, against where you were. */
function standing(id: string, before: { by: number; plain: string }, after: { by: number; plain: string }): string {
  const down = before.plain ? `${before.plain} down` : 'behind'
  if (before.by < 0 && after.by > 0) return `You were ${down}, now you’re ${after.plain ? `${after.plain} up` : 'ahead'}.`
  if (before.by < 0 && after.by === 0) return `You were ${down}, now it’s level.`
  if (before.by < 0) return after.plain ? `You were ${down}, now it’s only ${after.plain}.` : after.by >= -2 ? 'You’re back in the game.' : 'You’re still behind, but much closer.'
  if (before.by === 0) return pick(id, ['It was level before that.', 'That’s the difference between level and winning.', ''].slice(after.by >= 3 ? 0 : 2))
  return pick(id, ['And you were ahead already.', 'You were ahead, now it isn’t close.'].slice(0, after.by >= 5 ? 2 : 1))
}

/** What you got out of it, once it's over: `line` is the moves as they went, yours last. `brief` leaves out where that leaves you. */
export function closingLine(plan: LinePlan, id: string, fen: string, line: string[], brief = false): string {
  if (plan.kind === 'endgame')
    return plan.goal === 'win' ? pick(id, ['The full point stays yours.', 'That’s a whole point, not half of one.', 'No half points today.']) : pick(id, ['Half a point saved.', 'Half a point. Here, that’s a good day.', 'A draw you earned.'])
  const chess = new Chess(fen)
  const me = chess.turn() as Side
  const was = boardOf(fen)
  const before = lead(was, me)
  const moves: Move[] = []
  for (const uci of line) {
    const m = play(chess, uci)
    if (!m) break
    moves.push(m)
  }
  const last = moves.at(-1)
  if (!last) return ''
  if (chess.isCheckmate()) {
    const mine = moves.flatMap((m) => (m.color !== me && m.captured ? [m.captured] : []))
    const theirs = moves.flatMap((m) => (m.color === me && m.captured ? [m.captured] : []))
    const [gave] = cancel(mine, theirs)
    if (worth(gave) >= 3 && worth(mine) > worth(theirs)) return pick(id, [`You gave ${words(gave)} and got the king.`, `${upper(words(gave))} for the king. Good deal.`])
    if (before.by <= -3) return pick(id, [`You were ${before.plain ? `${before.plain} down` : 'well behind'}, and it was mate all along.`, 'You were losing on pieces, but the king is all that counts.', `${before.plain ? `Down ${before.plain}` : 'Far behind'}, and still winning on the spot.`])
    const n = Number(last.before.split(' ')[5])
    return pick(id, [`The game could have ended on move ${n}.`, `Game over on move ${n}.`, before.by > 0 ? 'You were ahead, but this ends it.' : 'One good look, and the game is over.'])
  }
  // What's still to come counts too: the engine's next moves, as far as they cost you most, or else them taking back where you
  // took last.
  const rest = plan.rest?.length === 3 && line.join() === plan.moves.join() ? plan.rest : null
  const more: Move[] = []
  for (const uci of rest ?? exchange(chess, last.to as Square).map((m) => m.lan)) {
    const m = play(chess, uci)
    if (m) more.push(m)
  }
  const cost = more.map((_, i) => more.slice(0, i + 1).reduce((sum, m) => sum + (m.captured ? VALUES[m.captured] * (m.color === me ? 1 : -1) : 0), 0))
  const upTo = rest ? (Math.min(0, ...cost) < 0 ? cost.indexOf(Math.min(...cost)) + 1 : 0) : more.length
  moves.push(...more.slice(0, upTo))
  const queened = moves.some((m) => m.color === me && m.promotion) && moves.every((m) => m.color === me || !m.captured || m.captured !== 'q')
  const [got, gave] = cancel(
    moves.flatMap((m) => (m.color === me && m.captured ? [m.captured] : [])),
    moves.flatMap((m) => (m.color !== me && m.captured ? [m.captured] : [])),
  )
  const net = lead(boardOf(moves.at(-1)!.after), me)
  const won = net.by - before.by
  // The line had something else in it: only what's sure.
  if (won < 2 || (!rest && plan.gain !== undefined && plan.gain < won) || (!got.length && !queened)) return plan.wins ? `That wins ${plan.wins}.` : ''
  const what = queened
    ? got.length && !gave.length
      ? `A new queen, and ${words(got)} on top.`
      : 'You have a new queen.'
    : !gave.length
      ? pick(id, [`${upper(words(got))} for nothing.`, `You win ${words(got)} and give nothing back.`, `That’s ${words(got)}, free.`])
      : got.join() === 'r' && gave.length === 1 && 'bn'.includes(gave[0])
        ? pick(id, [`Your ${NAMES[gave[0]]} for their rook. You win the exchange.`, `You give a ${NAMES[gave[0]]} and get a rook.`])
        : pick(id, [`You give ${words(gave)} and get ${words(got)}.`, `${upper(words(got))} for ${words(gave)}. Good deal.`])
  return brief ? what : [what, standing(id, before, net)].filter(Boolean).join(' ')
}

/** What keeps an endgame, after why: the other moves. */
export const othersLine = (goal: EndgameGoal | undefined, id: string) =>
  goal === 'win' ? pick(id, ['Any other move lets it go.', 'Every other move lets them back in.']) : pick(id, ['Any other move loses. Sometimes you just take the draw.', 'Everything else loses. Knowing that is half of endgames.', 'Any other move loses. No shame in holding.'])
