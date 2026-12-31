// A missed mate or tactic told in a few short sentences: what each of your moves does, what they have to answer, and why it
// ends the way it does. In words, never in notation, and only what the board shows.
import { Chess, type Move, type Square } from 'chess.js'
import { attackersOf, attacksFrom, boardOf, other, pins, VALUES, type Board, type Side } from './ideas'

const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const squares = (b: Board) => (Object.keys(b) as Square[]).filter((s) => b[s])
const list = (words: string[]) => (words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`)
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Enemy pieces worth going after that the piece on `from` attacks: the king aside, worth more than it or unguarded. */
function hits(b: Board, from: Square): Square[] {
  const me = b[from]!
  return attacksFrom(b, from).filter((s) => {
    const x = b[s]
    return x && x.color !== me.color && x.type !== 'k' && x.type !== 'p' && (VALUES[x.type] > VALUES[me.type] || !attackersOf(b, s, x.color as Side).length)
  })
}

/** Your pieces, the one that moved aside, that now attack something they didn't: the way was opened for them. */
function opened(was: Board, is: Board, m: Move): { by: Square; on: Square } | null {
  const enemy = other(m.color as Side)
  for (const by of squares(is).filter((s) => is[s]!.color === m.color && s !== m.to && 'brq'.includes(is[s]!.type) && was[s]))
    for (const on of attacksFrom(is, by)) {
      const x = is[on]
      if (x?.color === enemy && x.type !== 'p' && on !== m.to && !attacksFrom(was, by).includes(on) && (x.type === 'k' || VALUES[x.type] > VALUES[is[by]!.type] || !attackersOf(is, on, enemy).length)) return { by, on }
    }
  return null
}

/** Why a mated king has nowhere to go. */
function shutIn(b: Board, by: Move): string {
  const them = other(by.color as Side)
  const king = squares(b).find((s) => b[s]!.type === 'k' && b[s]!.color === them)!
  const around = attacksFrom(b, king)
  const own = around.filter((s) => b[s]?.color === them)
  if (own.length === around.length) return 'Their own pieces box the king in.'
  // The squares it could step to, and who takes them away (not counting the piece that gives mate).
  const free = around.filter((s) => b[s]?.color !== them)
  const without = { ...b, [king]: undefined } as Board
  const helpers = [...new Set(free.flatMap((s) => (attackersOf(without, s, by.color as Side).includes(by.to as Square) ? [] : attackersOf(without, s, by.color as Side).slice(0, 1))))]
  if (!helpers.length) return own.length >= 2 && own.every((s) => b[s]!.type === 'p') ? 'Their own pawns shut the king in.' : ''
  const names = [...new Set(helpers.map((s) => (b[s]!.type === 'k' ? 'your king' : `your ${b[s]!.type === by.piece ? 'other ' : ''}${NAMES[b[s]!.type]}`)))]
  return names.length > 2 ? '' : `${upper(list(names))} ${names.length > 1 ? 'cover' : 'covers'} the way out.`
}

/** Your move, as "Your queen takes the pawn with check and hits the rook". `back`: it takes back. */
function yours(m: Move, back: boolean, aim: Square | null, reply?: Move, next?: Move): string {
  const [was, is] = [boardOf(m.before), boardOf(m.after)]
  const name = `Your ${NAMES[m.piece]}`
  const check = new Chess(m.after).inCheck()
  const taken = reply?.captured && reply.to === m.to
  // Taken back for as much: a trade.
  const traded = next?.to === m.to && next.captured && VALUES[next.captured] >= VALUES[m.piece]
  if (taken && !traded && !m.promotion && VALUES[m.piece] > (m.captured ? VALUES[m.captured] : 0)) return `You give up the ${NAMES[m.piece]}${m.captured ? ` for a ${NAMES[m.captured]}` : ''}${check ? ', with check' : ''}`
  let said = m.isKingsideCastle() || m.isQueensideCastle() ? 'You castle' : m.captured ? `${name} ${back ? 'takes back' : `takes their ${NAMES[m.captured]}`}` : m.piece === 'p' && !m.promotion ? `${name} steps up` : m.promotion ? `${name} goes through` : check ? `${name} gives check` : `${name} moves in`
  if (m.promotion) said += ` and becomes a ${NAMES[m.promotion]}`
  const way = opened(was, is, m)
  const king = way && is[way.on]!.type === 'k'
  if (way && king) return `${said} and uncovers a check from your ${NAMES[is[way.by]!.type]}`
  if (check && (m.captured || m.promotion || /castle/.test(said))) said += ' with check'
  const at = hits(is, m.to as Square)
  // What the line goes on to take comes first; the rest only when it's a fork.
  const names = [...new Set((aim && at.includes(aim) ? [aim, ...at.filter((s) => s !== aim)] : at).map((s) => `their ${NAMES[is[s]!.type]}`))].slice(0, 2)
  // It's taken at once: what it hit doesn't matter.
  if (taken && !way) return said
  if (names.length && (check || at.length > 1)) return `${said} and hits ${list(names)}${check ? ' too' : ' at once'}`
  if (way) return `${said} and opens the way for your ${NAMES[is[way.by]!.type]} to hit their ${NAMES[is[way.on]!.type]}`
  if (names.length) return `${said} and attacks ${names[0]}`
  return said
}

/** A pin that makes the move work: nobody free to take you there, or what you take next can't run. */
function pinned(m: Move, reply?: Move, next?: Move): string {
  const b = boardOf(m.after)
  const [me, them] = [m.color as Side, other(m.color as Side)]
  if (reply?.to === m.to) return ''
  const held = pins(b).filter((p) => b[p.pinner]!.color === me)
  const guards = attackersOf(b, m.to as Square, them)
  const taken = new Chess(m.after).moves({ verbose: true }).some((x) => x.to === m.to)
  if (guards.length && !taken && guards.every((g) => b[g]!.type !== 'k' && held.some((p) => p.pinned === g && b[p.behind]!.type === 'k'))) {
    const names = [...new Set(guards.map((g) => NAMES[b[g]!.type]))]
    return `Their ${list(names)} ${guards.length > 1 ? 'are' : 'is'} pinned and can't take it.`
  }
  const stuck = next && reply?.from !== next.to && reply?.to !== next.to && held.find((p) => p.pinned === next.to && b[p.pinned]!.type !== 'p' && (b[p.behind]!.type === 'k' || VALUES[b[p.behind]!.type] > VALUES[b[p.pinned]!.type]))
  if (!stuck) return ''
  return b[stuck.behind]!.type === 'k' ? `Their ${NAMES[b[stuck.pinned]!.type]} is pinned and can't run.` : `If their ${NAMES[b[stuck.pinned]!.type]} moves, the ${NAMES[b[stuck.behind]!.type]} falls.`
}

/** Whether a line's telling has a pin in it (the words above). */
export const tellsPin = (steps: string[]) => /pinned| falls\./.test(steps.join(' '))

/** Their answer, or nothing when it's no more than a move. */
function theirs(r: Move, to: Square, even: boolean): string {
  const chess = new Chess(r.before)
  const forced = chess.moves().length === 1
  const check = chess.inCheck()
  const name = `Their ${NAMES[r.piece]}`
  if (r.to === to && r.captured) return `${name} ${forced ? 'has to take' : even ? 'takes back' : 'takes'}.`
  if (check && r.captured && r.piece !== 'k') return `${name} takes your ${NAMES[r.captured]}.`
  if (check && r.piece === 'k') return forced ? 'The king has one square.' : 'The king has to move.'
  if (check) return forced ? `Only the ${NAMES[r.piece]} can step in between.` : `${name} steps in between.`
  if (r.captured && r.captured !== 'p') return `They take your ${NAMES[r.captured]} first.`
  return ''
}

/**
 * The solution in up to four short sentences or pairs of them, one step each. `moves`: yours and
 * their answers, yours last. (What it comes to is lib/mistakeWords.ts, closingLine.)
 */
export function tellLine(fen: string, moves: string[]): string[] {
  const chess = new Chess(fen)
  const line: Move[] = []
  for (const uci of moves) {
    try {
      line.push(chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }))
    } catch {
      break
    }
  }
  const out: string[] = []
  const last = line.length - 1 - ((line.length - 1) % 2)
  for (let i = 0; i <= last; i += 2) {
    const m = line[i]
    const r = line[i + 1]
    const back = Boolean(line[i - 1]?.captured && line[i - 1].to === m.to)
    const next = line[i + 2]
    // A long line: its middle is told in one go.
    if (last >= 8 && i > 0 && i < last - 2) {
      if (i === 2) out.push(line.slice(2, last - 2).every((x, k) => k % 2 === 1 || x.san.includes('+')) ? 'Keep checking. They never get a free move.' : 'Keep going: every move makes a threat.')
      continue
    }
    if (i === last) {
      const then = i > 0 && !back ? 'Then your' : 'Your'
      if (chess.isCheckmate()) {
        const how = m.promotion ? `${then} pawn becomes a ${NAMES[m.promotion]}, and it's mate.` : m.captured ? `${then} ${NAMES[m.piece]} ${back ? 'takes back' : `takes their ${NAMES[m.captured]}`}, and it's mate.` : `${then} ${NAMES[m.piece]} gives mate.`
        out.push([how, shutIn(boardOf(m.after), m)].filter(Boolean).join(' '))
      } else if (m.captured) {
        const guards = attackersOf(boardOf(m.before), m.to as Square, other(m.color as Side)).length
        out.push(`${then} ${NAMES[m.piece]} ${back ? 'takes back' : `takes their ${NAMES[m.captured]}`}${guards || back ? '' : ', and nothing guards it'}.`)
      } else out.push(`${yours(m, back, null)}.`)
      continue
    }
    const said = `${yours(m, back, next?.captured && next.from === m.to ? (next.to as Square) : null, r, next)}.`
    out.push([said, pinned(m, r, next), r ? theirs(r, m.to as Square, Boolean(m.captured && VALUES[m.captured] >= VALUES[m.piece])) : ''].filter(Boolean).join(' '))
  }
  return out
}
