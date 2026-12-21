import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js'
import type { Color } from './evaluation'
import type { ExplainInput } from './explain'
import { NAMES, other, relRank, type Side } from './ideas'
import { uciToMove } from './tree'

// The coach talks without notation: most beginners don't read "Nxe5" or "the d6 pawn", and the board shows where
// things are. The facts come written with moves and squares; this says them by piece and owner ("their knight takes
// your pawn").

const SAN = String.raw`(?:O-O(?:-O)?|(?:[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8]|[a-h][1-8])(?:=[QRBN])?)[+#]?`
/** A move, as against a square on its own: a pawn move and a square look the same, so a pawn's is matched by its place in the sentence. */
const LOUD = String.raw`(?:O-O(?:-O)?|(?:[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8])(?:=[QRBN])?)[+#]?`
const PIECE: Record<string, PieceSymbol> = { K: 'k', Q: 'q', R: 'r', B: 'b', N: 'n', O: 'k' }
const re = (s: string, flags = 'g') => new RegExp(s.replace(/SAN/g, SAN).replace(/LOUD/g, LOUD), flags)

/** Any move or square still written as notation. */
export const NOTATION = re(String.raw`\bLOUD|\b[a-h][1-8]\b|\b[a-h]-(?:file|pawn)\b`, '')

interface Shown {
  /** The position after each stretch of moves, the likeliest to be meant first. */
  boards: Chess[]
  moves: Move[]
}

function playOut(fen: string, pv: string[], max = 10): Shown {
  const chess = new Chess(fen)
  const out: Shown = { boards: [], moves: [] }
  for (const uci of pv.slice(0, max)) {
    try {
      out.moves.push(chess.move(uciToMove(uci)))
    } catch {
      break
    }
    out.boards.push(new Chess(chess.fen()))
  }
  return out
}

/** The line in words: `text` with its moves and squares said by piece. */
export function spoken(text: string, input: ExplainInput, you: Color | null): string {
  const me: Side = input.fenBefore.split(' ')[1] as Side
  const before = new Chess(input.fenBefore)
  const real = playOut(input.fenBefore, [input.uci, ...input.reply.pv])
  const best = playOut(input.fenBefore, input.best.pv)
  const whose = (c: Side) => (you === null ? (c === 'w' ? 'White’s' : 'Black’s') : (you === 'white') === (c === 'w') ? 'your' : 'their')

  /** One sentence, read against the position it's about: the better move's own line, or the game's. */
  const say = (s: string): string => {
    const about = /better option|missed/.test(s)
    const [first, second] = about ? [best, real] : [real, best]
    const boards = [first.boards[0], before, ...first.boards.slice(1), ...second.boards].filter(Boolean)
    /** Whose piece stands on a square, of that kind. */
    const on = (sq: string, type?: string) => {
      for (const b of boards) {
        const p = b.get(sq as Square)
        if (p && (!type || NAMES[p.type] === type)) return p
      }
      return undefined
    }
    const bare = (san: string) => san.replace(/[+#]/g, '')
    const move = (san: string) => {
      const all = [...first.moves.slice(about ? 0 : 1), ...second.moves].filter((m) => bare(m.san) === bare(san))
      // Both sides can have a move that's written the same: "Now …" and "but …" are about the other side's.
      return all.find((m) => (m.color === me) !== /^Now |\bbut /.test(s)) ?? all[0]
    }
    const typeOf = (san: string) => PIECE[san[0]] ?? 'p'
    /** "their knight", by the move it makes. */
    const by = (san: string) => {
      const m = move(san)
      const name = NAMES[typeOf(san)]
      if (m) return `${whose(m.color)} ${name}`
      // A move that isn't in a line (a threat): whoever can play it with the move.
      for (const [c, b] of [[me, real.boards[0]], [other(me), before], [other(me), real.boards[0]]] as [Side, Chess | undefined][]) {
        const fen = b?.fen().split(' ')
        if (!fen) continue
        try {
          const chess = new Chess([fen[0], c, fen[2], '-', fen[4], fen[5]].join(' '), { skipValidation: true })
          if (chess.moves().some((x) => bare(x) === bare(san))) return `${whose(c)} ${name}`
        } catch {
          // Not a position this side could move in.
        }
      }
      return `the ${name}`
    }
    /** What a move does, said without its square: "their knight takes". */
    const does = (san: string) => `${by(san)} ${san.includes('x') ? 'takes' : /[+#]/.test(san) ? 'gives check' : 'moves'}`
    const swap = (from: string, to: (...m: string[]) => string) => {
      s = s.replace(re(from), (...m) => to(...(m.filter((x) => typeof x === 'string' || x === undefined) as string[])))
    }

    // Whole turns of phrase first.
    swap(String.raw`: it ends with .*(?=\.)`, () => '')
    swap(String.raw`, which castles(?=\.)`, () => '')
    swap(String.raw`\bwas to take the (\w+) with the \1\b`, (_, piece) => (you === null ? `was to take the ${piece} with their own` : `was to take ${whose(other(me))} ${piece} with ${whose(me) === 'your' ? 'yours' : 'theirs'}`))
    swap(String.raw`(bring the (\w+) [^,]+), which saves the \2`, (_, way) => `${way}, which saves it`)
    swap(String.raw`, which sacrifices the \w+`, () => ' as a sacrifice')
    swap(String.raw`: (SAN) wins `, (m, san) => (about ? `, so ${by(san)} can win ` : m))
    swap(String.raw`missed (?:SAN), and (SAN) wins `, () => 'missed a chance to win ')
    // A quiet move first, then the win: the win is the point.
    swap(String.raw`^(?:Now )?(SAN), then (SAN) wins `, (m, a, b) => (a.includes('x') ? m : `Now ${by(b)} can win `))
    swap(String.raw`\bSAN castles, but it’s not the best`, () => 'Castling is fine, but it’s not the best')
    swap(String.raw`^SAN is a check that leads nowhere`, () => 'The check leads nowhere')
    swap(String.raw`\b([Tt]hreatens?|[Ss]tops?) (SAN) mate`, (_, v, m) => `${v} mate ${/^t/i.test(v) ? 'with' : 'by'} ${by(m)}`)
    swap(String.raw`[Dd]eals? with (?:the|\S+) threat of (SAN), which `, (m) => m.replace(re('SAN'), 'a move'))
    swap(String.raw`: after (SAN), (SAN) follows`, (_, a, b) => (a.includes('x') && b.includes('x') ? `. If ${by(a)} takes, ${by(b)} takes back` : ''))
    swap(String.raw`(SAN) forces (SAN), and now nothing guards ([a-h][1-8])`, (_, a, b, sq) => {
      const p = first.boards[1]?.get(sq as Square)
      return `${by(a)} forces ${by(b)} to ${b.includes('x') ? 'take' : 'move'}, and ${p ? `now nothing guards ${whose(p.color)} ${NAMES[p.type]}` : 'that leaves a hole'}`
    })
    // Getting something ready.
    swap(String.raw`\b([Pp])repare(s?) (SAN)(, with check|, offering a trade of queens)?(: the \w+ (?:clears the way|covers [a-h][1-8]))?`, (_, p, one, m, purpose, how) => {
      const verb = (v: string) => (p === 'P' ? v[0].toUpperCase() + v.slice(1) : v)
      const piece = by(m)
      if (m.startsWith('O')) return `${verb(one ? 'gets' : 'get')} ready to castle`
      if (purpose === ', with check') return `${verb(one ? 'gets' : 'get')} ready for a check with ${piece}`
      if (purpose) return `${verb(one ? 'gets' : 'get')} ready to offer a trade of queens`
      if (how?.endsWith('way')) return `${verb(one ? 'makes' : 'make')} way for ${piece}`
      return typeOf(m) === 'p' ? `${verb(one ? 'gets' : 'get')} ready to push ${piece.replace(/ pawn$/, '')} pawn` : `${verb(one ? 'gets' : 'get')} ready to bring in ${piece}`
    })
    swap(String.raw`missed (LOUD|[a-h][1-8]),? which wins ([^.]+)`, (_, m, what) => `missed a chance to win ${what}${/ for /.test(what) ? '' : ` with ${by(m)}`}`)
    swap(String.raw`missed (LOUD|[a-h][1-8][+#]?), (which|and) `, (_, m, link) => `missed ${m.includes('x') ? 'taking' : m.startsWith('O') ? 'castling' : 'a move'} with ${by(m)}, ${link} `.replace('castling with your king', 'castling').replace('castling with their king', 'castling'))
    swap(String.raw`opens? the way for (SAN)`, (m, san) => m.replace(san, by(san)))
    // The move just played, at the head of its own sentence.
    const played = bare(input.san).replace(/[=-]/g, '.')
    s = s.replace(new RegExp(String.raw`^${played}[+#]? (?=[a-z]+s\b)`), 'The move ')
    // The square it guards or covers: what stands there, or whose piece wants it, or nothing worth saying.
    swap(String.raw`, which (guards|covers) ([a-h][1-8])(?:, where (\S+ \w+) wants to go)?`, (_, v, sq, wants) => {
      const p = about ? best.boards[0]?.get(sq as Square) : undefined
      return wants ? `, which guards the square ${wants} wants` : p && p.color === me && sq !== input.best.pv[0]?.slice(2, 4) ? `, which ${v} ${whose(me)} ${NAMES[p.type]}` : ''
    })
    swap(String.raw`: a pawn guards [a-h][1-8], and`, () => ': a pawn guards it, and')
    swap(String.raw`passed pawn (?:to|on) [a-h][1-8]`, () => 'passed pawn')
    swap(String.raw`push the pawn, which pushes the passed pawn`, () => 'push the passed pawn')
    swap(String.raw`: the pawn on [a-h][1-8] cramps`, () => ': the pawn cramps')
    swap(String.raw`\bthe [a-h]-file`, () => 'the file')
    swap(String.raw`\bthe (open|half-open) [a-h]-file`, (_, kind) => `the ${kind} file`)

    // Pieces named by their square. What's won or taken needs no owner; anything else says whose it is.
    const NAMED = String.raw`the (?:(undefended|hanging|threatened|attacked) )?(?:([a-h][1-8]) pawn|(pawn|knight|bishop|rook|queen|king) on ([a-h][1-8]))`
    swap(String.raw`\b((?:wins?|win|hands (?:them|you|White|Black)|takes?) )${NAMED}( and ${NAMED})?`, (_, verb, __, p1, n1, ___, two, ____, p2, n2) => {
      const a = (pawn: string | undefined, name: string | undefined) => (verb.startsWith('take') && !pawn ? `the ${name}` : `a ${pawn ? 'pawn' : name}`)
      return `${verb}${a(p1, n1)}${two ? ` and ${a(p2, n2)}` : ''}`
    })
    swap(String.raw`\b${NAMED}`, (_, adj, pawn, name, at) => {
      const type = pawn ? 'pawn' : name
      const p = on(pawn ?? at, type)
      return `${p ? whose(p.color) : 'the'} ${adj ? `${adj} ` : ''}${type}`
    })

    // The moves left: as who makes them.
    swap(String.raw`\bIf (SAN),`, (_, m) => `If ${does(m)},`)
    swap(String.raw`\b(LOUD|[a-h][1-8][+#]?) is mate`, (_, m) => `${by(m)} gives mate`)
    swap(String.raw`\b(LOUD|[a-h][1-8][+#]?)(?= (?:still )?(?!as\b)[a-z]+s\b| (?:follow|come)\b| and (?:SAN))`, (_, m) => by(m))
    swap(String.raw`\b(LOUD|[a-h][1-8][+#]?)(?=, then\b)`, (_, m) => does(m))
    swap(String.raw`\b(LOUD)`, (_, m) => does(m))

    s = s.replace(/\bguards [a-h][1-8]\b/g, 'guards the square').replace(/\ba (pawn|knight|bishop|rook) and a \1\b/g, 'two $1s')
    // Two of a kind: "your rook and your rook", "their bishop and their pawn".
    s = s
      .replace(/\b(your|their|White’s|Black’s) (\w+) and (?:\1 )?\2\b/g, '$1 two $2s')
      .replace(/\b(your|their|White’s|Black’s) (\w+) and \1 (\w+)/g, '$1 $2 and $3')
      .replace(/\bthe king and (your|their|White’s|Black’s) /g, '$1 king and ')
    // Watching, a side's own pieces are "their" once it's been named: "White protects their hanging pawn".
    const side = me === 'w' ? 'White' : 'Black'
    if (you === null && new RegExp(`^(${side}\\b|They )`).test(s)) s = s.replace(new RegExp(`(?<=.)\\b${side}’s (?=(?:\\w+ )?(?:pawn|knight|bishop|rook|queen|king)\\b)`, 'g'), 'their ')
    return s.charAt(0).toUpperCase() + s.slice(1)
  }
  return text
    .split(/(?<=[.!?]) (?=\S)/)
    .map(say)
    .join(' ')
}

/** Which way a piece goes, as a coach would say it: the board shows the square. */
export function wayWords(m: Move): string {
  const [a, b] = [relRank(m.from, m.color), relRank(m.to, m.color)]
  if (m.piece === 'k') return 'move the king'
  const way = a === 0 && b > 0 && m.piece !== 'r' ? 'out' : b < a ? 'back' : b === a ? 'over' : m.piece === 'r' ? 'up' : 'forward'
  return `bring the ${NAMES[m.piece]} ${way}`
}
