import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js'
import type { Color } from './evaluation'
import { nullMoveFen, type Explanation, type ExplainInput, type ExplainRow } from './explain'
import { NAMES, other, type Side } from './ideas'
import { uciToMove } from './tree'

// Explain's rows, said to the player: "you" is always the player and "they" the opponent, whoever made the move, and
// moves are told in words ("bring the bishop to c6") with a square only where it says which piece or where to. The
// lines under the rows, which play on the board, keep their notation. Watching a game, the sides go by name.

const SAN = String.raw`(?:O-O(?:-O)?|(?:[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8]|[a-h][1-8])(?:=[QRBN])?)[+#]?`
/** A move with its number ("30.Bxb7", "36…Nf8"), or one after the dots alone ("…Bb7"). */
const MOVE = String.raw`(?:(?:\d+(?:\.|…)|…)${SAN})`
const PIECE_AT = String.raw`the (?:(undefended|hanging|threatened|attacked) )?(?:([a-h][1-8]) pawn|(pawn|knight|bishop|rook|queen|king) on ([a-h][1-8]))`
const re = (s: string, flags = '') => new RegExp(s.replace(/MOVE/g, MOVE).replace(/SAN/g, SAN), flags)
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const lower = (s: string) => (/^(White|Black)\b/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1))

interface Played {
  move: Move
  /** What the move before it took on, to tell taking back. */
  back: boolean
}

/** Everything the rows can talk about: the game's line, the better one, the threats, and the row's own. */
function playOut(fen: string, uci: string[], previous?: string): { moves: Played[]; boards: Chess[] } {
  const chess = new Chess(fen)
  const boards = [new Chess(fen)]
  const moves: Played[] = []
  let took = previous?.slice(2, 4)
  for (const u of uci.slice(0, 14)) {
    try {
      const move = chess.move(uciToMove(u))
      moves.push({ move, back: Boolean(move.captured) && took === move.to })
      took = move.captured ? move.to : undefined
      boards.push(new Chess(chess.fen()))
    } catch {
      break
    }
  }
  return { moves, boards }
}

/** The rows in words, for the player who has `you`'s pieces, or (null) for someone watching. */
export function inWords(told: Explanation, input: ExplainInput, you: Color | null): Explanation {
  const me = input.fenBefore.split(' ')[1] as Side
  const them = other(me)
  const game = playOut(input.fenBefore, [input.uci, ...input.reply.pv], input.previous)
  const fenAfter = game.boards[1]?.fen() ?? input.fenBefore
  const nullBefore = nullMoveFen(input.fenBefore)
  const nullAfter = nullMoveFen(fenAfter)
  const common = [
    game,
    playOut(input.fenBefore, input.best.pv, input.previous),
    ...(nullBefore ? [playOut(nullBefore, input.threat?.pv ?? [])] : []),
    ...(nullAfter ? [playOut(nullAfter, input.ownThreat?.pv ?? [])] : []),
    ...(input.second ? [playOut(input.fenBefore, [input.second.move], input.previous)] : []),
  ]

  const isYou = (c: Side) => you !== null && (you === 'white') === (c === 'w')
  const name = (c: Side) => (you === null ? (c === 'w' ? 'White' : 'Black') : isYou(c) ? 'you' : 'they')
  const whose = (c: Side) => (you === null ? `${name(c)}’s` : isYou(c) ? 'your' : 'their')
  /** "take" for you and them, "takes" for a side by name (or "your opponent"). */
  const conj = (base: string, one: boolean) => (!one ? base : base === 'have' ? 'has' : /(sh|ch|x|ss)$/.test(base) ? `${base}es` : `${base}s`)
  const named = you === null

  const wordRow = (row: ExplainRow): ExplainRow => {
    const own = row.play ? playOut(row.play.fen, row.play.uci, row.play.fen === input.fenBefore ? input.previous : row.play.fen === fenAfter ? input.uci : undefined) : null
    // "Their threat of Bxg5" is about the threat's own line: the same move may come up later in the game's, as a take-back.
    const threat = nullBefore && input.threat && /^Deals with .*threat of /.test(row.text) ? [playOut(nullBefore, input.threat.pv)] : []
    const worlds = [...threat, ...(own ? [own] : []), ...common]

    /** The move a piece of notation stands for: its number says whose it is. */
    const find = (token: string, side?: Side): { played: Played | null; side: Side; san: string } => {
      const [, n, dots, san] = token.match(/^(\d*)(\.|…)?(.*)$/)!
      const c: Side | undefined = dots === '.' ? 'w' : dots === '…' && n ? 'b' : side
      const bare = (s: string) => s.replace(/[+#]/g, '')
      for (const w of worlds) {
        const hit = w.moves.find((p) => bare(p.move.san) === bare(san) && (!c || p.move.color === c) && (!n || Number(p.move.before.split(' ')[5]) === Number(n)))
        if (hit) return { played: hit, side: hit.move.color, san }
      }
      // Not in a line we have: any position where that side can play it.
      for (const w of worlds)
        for (const b of w.boards) {
          if (c && b.turn() !== c) continue
          const move = b.moves({ verbose: true }).find((x) => bare(x.san) === bare(san))
          if (move) return { played: { move, back: false }, side: move.color, san }
        }
      return { played: null, side: c ?? me, san }
    }
    const typeOf = (san: string): PieceSymbol => (/^[KQRBN]/.test(san) ? (san[0].toLowerCase() as PieceSymbol) : san.startsWith('O') ? 'k' : 'p')

    /** "their d7 bishop", "your queen": the square only where a side has more than one of the kind. */
    const piece = (type: string, at: string, owner?: Side, adj = '') => {
      let c = owner
      if (!c)
        for (const w of worlds) {
          const p = w.boards.map((b) => b.get(at as Square)).find((x) => x && NAMES[x.type] === type)
          if (p) {
            c = p.color
            break
          }
        }
      const square = type === 'queen' || type === 'king' ? '' : `${at} `
      return `${c ? whose(c) : 'the'} ${adj ? `${adj} ` : ''}${square}${type}`
    }
    /** Pieces and moves inside a phrase: "pins the bishop on d7 to the rook", "opens the way for 30.Bxb7". */
    const inside = (s: string, owner?: Side) =>
      s
        .replace(re(PIECE_AT, 'g'), (_, adj, pawn, type, at) => piece(pawn ? 'pawn' : type, pawn ?? at, owner, adj))
        .replace(re('MOVE', 'g'), (t) => {
          const f = find(t)
          return `${whose(f.side)} ${NAMES[typeOf(f.san)]}`
        })
        .replace(/\b(White|Black)’s (?=least|pieces|king)/g, (_, c) => `${whose(c === 'White' ? 'w' : 'b')} `)
        .replace(/\bthe exchange\b/g, 'a rook for a smaller piece')
        .replace(/\bthe king and (their|your|White’s|Black’s) /g, '$1 king and ')
        .replace(/\b(their|your|White’s|Black’s) ((?:\w\d )?\w+) and \1 /g, '$1 $2 and ')
        .replace(/\b(pawn|knight|bishop|rook) and \1\b/g, 'two $1s')

    /** What a move is, as an order: "take their h6 pawn with the bishop", "push the pawn to d4", "castle". */
    const order = (token: string, opts: { side?: Side; out?: boolean } = {}): string => {
      const f = find(token, opts.side)
      const { san } = f
      const m = f.played?.move
      const check = /\+/.test(san) ? (san.includes('x') ? ', with check' : ' with check') : ''
      if (san.startsWith('O')) return `castle${san.startsWith('O-O-O') ? ' queenside' : ''}${check}`
      const type = NAMES[typeOf(san)]
      const to = m?.to ?? san.replace(/=.|[+#]/g, '').slice(-2)
      const by = type === 'pawn' ? 'a pawn' : `the ${type}`
      const queens = /=/.test(san) ? ', making a queen' : ''
      if (san.includes('x')) {
        if (f.played?.back) return `take back with ${by}${queens}${check}`
        return `take ${m?.captured ? (m.isEnPassant() ? `${whose(other(m.color))} pawn` : piece(NAMES[m.captured], to, other(m.color))) : `on ${to}`} with ${by}${queens}${check}`
      }
      if (type === 'pawn') return queens ? `push the pawn to ${to}${queens}${check}` : `push the pawn to ${to}${check}`
      return `${type === 'king' ? 'move' : 'bring'} the ${type} ${opts.out ? 'out ' : ''}to ${to}${check}`
    }
    /** A move and what it does: "win their b7 pawn with the bishop", "bring the bishop to c6, which pins …". */
    const doing = (token: string, rest: string, side?: Side): string => {
      const f = find(token, side)
      const c = f.side
      const m = f.played?.move
      const by = typeOf(f.san) === 'p' ? 'a pawn' : `the ${NAMES[typeOf(f.san)]}`
      const plain = order(token, { side })
      const tail = rest.trim().replace(/^, /, '')
      let x: RegExpMatchArray | null
      if (!tail || /^(castles|takes back)\b/.test(tail)) return plain
      if (tail === 'is mate') return `${plain}, and it’s checkmate`
      if ((x = tail.match(/^starts a mate in (\d+)/))) return `${plain.replace(/,? with check$/, '')}, and it’s mate in ${x[1]}`
      if (/^leads to mate/.test(tail)) return `${plain}, and it leads to mate`
      if (/^brings the rook to the seventh rank/.test(tail)) return `${plain}, the seventh rank`
      if (/^develops the /.test(tail)) return order(token, { side, out: true })
      if (/^was a little better/.test(tail)) return `${plain}, a little better`
      if (/^wins it back$/.test(tail)) return `win it back with ${by}`
      if (/^sacrifices the /.test(tail)) return `${plain}, as a sacrifice`
      if ((x = tail.match(/^pushes the passed pawn to \w\d(.*)$/))) return `push the passed pawn to ${m?.to}${x[1]}`
      if ((x = tail.match(/^gives up the (\w+)(?: for the .+?)?(?: with check)?: (.+) can take it$/))) return `${plain}, giving up the ${x[1]}. ${upper(inside(x[2] === 'the king' ? `${whose(other(c))} king` : x[2], other(c)))} can take it`
      if ((x = tail.match(re('^forces (…?SAN), and now nothing guards ([a-h][1-8])$')))) return `${plain}, which forces ${name(other(c)) === 'you' ? 'you' : named ? name(other(c)) : 'them'} to ${order(x[1], { side: other(c) })}, and now nothing guards ${x[2]}`
      if ((x = tail.match(re('^guards ([a-h][1-8]) against (MOVE)')))) return `${plain}, which guards ${x[1]} against ${inside(x[2])}`
      if ((x = tail.match(re('^prepares (…?SAN|MOVE)(, with check|, offering a trade of queens)?$')))) return `${plain}, getting ready to ${order(x[1], { side: c })}${x[2] ?? ''}`
      // A quiet move or a trade first, then the win.
      if ((x = tail.match(re('^then (MOVE) (.+)$')))) return `${plain}, then ${doing(x[1], x[2])}`
      if ((x = tail.match(/^(?:wins|win) (.+)$/))) {
        const what = inside(x[1], other(c))
        // The capture itself is the win.
        const taken = m?.captured && !f.played?.back && !m.isEnPassant() ? piece(NAMES[m.captured], m.to, other(c)) : null
        const chk = /\+/.test(f.san) ? ', with check' : ''
        if (taken && what === `the ${NAMES[m!.captured!]}`) return `win ${taken} with ${by}${chk}`
        if (taken && what.startsWith(taken)) return `win ${what} with ${by}${chk}`
        if (taken && what.startsWith(`the ${NAMES[m!.captured!]} for `)) return `win ${taken}${what.slice(4 + NAMES[m!.captured!].length)} with ${by}${chk}`
        if (taken && m!.captured === 'r' && what === 'a rook for a smaller piece') return `win ${taken} for a smaller piece with ${by}${chk}`
        if (taken && /^a (piece|pawn|rook|queen)$/.test(what)) return plain
        return `${plain}, which wins ${what}`
      }
      if (/^saves the (attacked )?\w+$/.test(tail) && m && tail.endsWith(NAMES[m.piece])) return `${plain}, which saves it`
      if (/^covers \w\d$/.test(tail) || /^[a-z]+s\b/.test(tail)) return `${plain}, which ${inside(tail)}`
      return `${plain}, ${inside(tail)}`
    }
    /** "you take", "they take", "White takes": an order as something a side does, every verb of it. */
    const does = (c: Side, what: string) => `${name(c)} ${conj(what.split(' ')[0], named)}${what.slice(what.split(' ')[0].length)}`.replace(/, then (take|win|push|bring|move|castle)\b/, (m, v) => (named ? `, then ${conj(v, true)}` : m))
    const can = (c: Side, what: string, verb: 'can' | 'could') => upper(`${name(c)} ${verb} ${what}`)

    /** Where the game stands: written for the side that moved ("you’re still better") and the other by name. */
    const standing = (s: string): string => {
      const be = (c: Side) => (named ? `${name(c)} is` : `${name(c)}’re`)
      const would = (c: Side) => (named ? `${name(c)} would` : `${name(c)}’d`)
      // In one pass: what's already been said to "you" mustn't be read again as the side that moved.
      return s.replace(/\b(White|Black)(’s king| is| stays| has| ends| can’t)\b|\b[Yy]ou(’d| still have|’re| can’t)(?= |$)/g, (_, side, v, mover) => {
        const c: Side = side ? (side === 'White' ? 'w' : 'b') : me
        const what = (v ?? mover) as string
        if (what === '’s king') return `${whose(c)} king`
        if (what === '’d') return would(c)
        if (what === '’re' || what === ' is') return be(c)
        if (what === ' still have') return `${name(c)} still ${named ? 'has' : 'have'}`
        if (what === ' has') return `${name(c)} ${named ? 'has' : 'have'}`
        return `${name(c)}${named ? what : what.replace(/s$/, '')}`
      })
    }

    const sentence = (raw: string, i: number): string => {
      // In the rows as they come, "your" is whoever moved.
      const s = raw.replace(/\.$/, '').replace(/\byour (?=\w+ and )/g, `${whose(me)} `)
      const score = s.match(/ \([^()]*\d[^()]*\)$/)?.[0] ?? ''
      const body = score ? s.slice(0, -score.length) : s
      const end = `${score}.`
      let x: RegExpMatchArray | null
      if (body === 'You had a winning shot') return `${upper(name(me))} had a winning shot.`
      // Rows written for a side by name or as "you" already.
      if (/^(it’s about level|it stays about level|you|White|Black)\b/i.test(body) && !/ was threatening /.test(body)) return `${upper(standing(body))}${end}`
      if ((x = body.match(re('^(White|Black) was threatening (SAN), which (.+)$')))) return `${upper(name(them))} ${named ? 'was' : 'were'} threatening to ${doing(x[2], x[3], them)}${end}`

      // After a move, where it stands.
      if ((x = body.match(re('^After (MOVE)(, which guards [a-h][1-8])?, (.+)$')))) {
        const c = /^…/.test(x[1]) ? them : find(x[1]).side
        const what = order(x[1], { side: c })
        return row.key === 'loses' ? `${can(c, what, 'can')}. ${upper(standing(x[3]))}${end}` : `After ${does(c, what)}${x[2] ?? ''}, ${standing(x[3])}${end}`
      }
      if ((x = body.match(re('^(MOVE) was the move(?:: (.+))?$')))) {
        const c = find(x[1]).side
        const rest = x[2] ?? ''
        if (rest.startsWith('it stays') || (rest && !rest.startsWith('it '))) return `${can(c, order(x[1]), 'could')}. ${upper(standing(rest))}${end}`
        return `${can(c, doing(x[1], rest.replace(/^it /, '')), 'could')}${end}`
      }
      // What follows once it's taken: "24.Qxd7 wins the queen", "24…e4 and 25…Qf5 follow".
      if (row.key === 'take') {
        if ((x = body.match(/^The (\w+) has left (\w\d), so (.+)$/))) return `${upper(piece(x[1], x[2]).replace(` ${x[2]} `, ' '))} has left ${x[2]}, so ${lower(sentence(`${x[3]}.`, i))}`
        const parts = body.split(/, and (?=\d)| and (?=\d+[.…])/)
        const said = parts.map((p) => {
          const y = p.match(re('^(MOVE)(?: (.+))?$'))
          if (!y) return inside(p)
          const c = find(y[1]).side
          const rest = (y[2] ?? '').replace(/^(follows?|comes? with check(?: after check)?)(: (?:White|Black)’s king is stuck in the middle)?$/, (_, _how, stuck) => (stuck ? standing(stuck) : ''))
          return rest.startsWith(':') ? `${does(c, order(y[1]))}${rest}` : /^forks/.test(rest) ? `${does(c, order(y[1]))}, which ${inside(rest, other(c))}` : does(c, doing(y[1], rest))
        })
        return `${upper(said.join(', then '))}${end}`
      }
      // A few moves played out before the point: "23.Nf6+ Kh8 24.Qe6 wins the exchange".
      if ((x = body.match(re('^(MOVE(?: (?:MOVE|SAN))+) ([a-z].+)$')))) {
        const tokens = x[1].split(' ')
        const first = find(tokens[0]).side
        const sideOf = (k: number) => (k % 2 ? other(first) : first)
        const last = tokens.length - 1
        return `${upper(tokens.map((t, k) => does(sideOf(k), k === last ? doing(t, x![2], sideOf(k)) : order(t, { side: sideOf(k) }))).join(', '))}${end}`
      }
      // The better move, the chance, the reply that punishes it.
      if ((x = body.match(re('^(MOVE)(,? .+)$')))) {
        const f = find(x[1])
        const rest = x[2].trim()
        if (row.key === 'result') return `${upper(does(f.side, doing(x[1], rest)))}${end}`
        // The move played, told as played: "You take back with the queen, giving up the queen."
        if (row.key === 'idea') return `${upper(does(f.side, doing(x[1], rest)))}${end}`
        const what = doing(x[1], rest)
        return `${can(f.side, what, row.key === 'loses' ? 'can' : 'could')}${/mate in \d+$/.test(what) && /M/.test(score) ? '.' : end}`
      }
      if ((x = body.match(re('^(.+?): (MOVE) was next$')))) return `${x[1]}. Next best was to ${order(x[2])}${end}`
      if ((x = body.match(re('^Next is (MOVE) mate(?:: (.+))?$')))) return `Next is mate${mateWith(x[1])}${x[2] ? `: ${guard(x[2])}` : ''}${end}`
      if ((x = body.match(re('^(It s|S)tarts a mate in (\\d+)(?:: it ends with (MOVE)(?:, and (.+))?)?$')))) {
        const tail = x[3] ? `: it ends with ${whose(find(x[3]).side)} ${NAMES[typeOf(find(x[3]).san)]} on ${landing(x[3])}${x[4] ? `, and ${guard(x[4])}` : ''}` : ''
        return `${x[1] === 'S' ? `${upper(subject(i))} ${conj('start', singular(i))} a mate in ${x[2]}` : `It starts a mate in ${x[2]}`}${tail}${end}`
      }
      if ((x = body.match(re('^Misses (?:MOVE|it)$')))) return `${upper(does(me, 'miss the chance'))}${end}`
      if (body === 'The check leads nowhere') return `The check leads nowhere${end}`
      if ((x = body.match(re('^Does nothing about (SAN)$')))) return `${upper(name(me))} ${named ? 'does' : 'do'} nothing about it${end}`
      if ((x = body.match(re('^(Takes the \\w+, but n|N)othing saves the king now: (?:(MOVE) is mate|(.+))$')))) {
        const mate = x[2] ? `${whose(find(x[2]).side)} ${NAMES[typeOf(find(x[2]).san)]} gives mate on ${landing(x[2])}` : x[3]
        const took = x[1] === 'N' ? 'Nothing' : `${upper(subject(i))} ${conj('take', singular(i))} ${x[1].slice(6).replace(/n$/, '')}nothing`
        return `${took} saves ${whose(me)} king now: ${mate}${end}`
      }
      // What the move does: "Pins the knight on c6 to the king" → "You pin their c6 knight to the king".
      if (/^[A-Z][a-z]+s\b/.test(body) && !/^(This|Its|Nothing)\b/.test(body)) {
        const who = subject(i)
        const one = singular(i)
        let act = body
        if ((x = act.match(re('^Prepares (MOVE)(, with check|, offering a trade of queens)?(?:: .+)?$')))) return `${upper(who)} ${conj('get', one)} ready to ${order(x[1])}${x[2] ?? ''}${end}`
        if ((x = act.match(re('^(Threatens|Stops) (MOVE) mate(: .+)?$')))) return `${upper(who)} ${conj(x[1] === 'Stops' ? 'stop' : 'threaten', one)} ${x[1] === 'Stops' ? `mate by ${whose(find(x[2]).side)} ${NAMES[typeOf(find(x[2]).san)]} on ${landing(x[2])}` : `mate${mateWith(x[2])}`}${x[3] ? `: ${guard(x[3].slice(2))}` : ''}${end}`
        if ((x = act.match(re('^Threatens (SAN), which (.+)$')))) return `${upper(who)} ${conj('threaten', one)} to ${doing(x[1], x[2], me)}${end}`
        if ((x = act.match(re('^Deals with (?:White|Black)’s threat of (SAN), which (.+)$')))) return `${upper(who)} ${conj('stop', one)} ${whose(them)} threat to ${doing(x[1], x[2], them)}${end}`
        if ((x = act.match(re('^Gives check: after (MOVE), (MOVE) follows$')))) return `${upper(who)} ${conj('give', one)} check. After ${does(them, order(x[1]))}, ${name(me)} can ${order(x[2])}${end}`
        // A piece the move takes or wins is theirs.
        act = act.replace(re(`^(Takes|Wins|Attacks|Kicks|Pins|Traps|Forks|Challenges) (.+)$`), (_, v, what) => `${v} ${inside(what.replace(/^(.*?)(, then |, and |: |$)/, (_m: string, a: string, b: string) => `${inside(a, them)}${b}`))}`)
        act = act.replace(/^(Stops guarding|Saves|Protects) (.+?)(?=, |$)/, (_, v, what) => `${v} ${inside(what, me)}`)
        act = inside(act)
          .replace(/^Takes back the (\w+)$/, 'Takes back the $1')
          .replace(/^Opens (a line for|the way for) /, 'Opens $1 ')
          .replace(/(cramps|:) (White|Black)’s pieces/, (_, a, side) => `${a} ${whose(side === 'White' ? 'w' : 'b')} pieces`)
          .replace(/^Skewers the /, `Skewers ${whose(them)} `)
          .replace(/^(Forks|Gives|Steps) the king\b/, (_, v) => `${v} ${v === 'Forks' ? whose(them) : whose(me)} king`)
        const verb = (v: string) => (one ? v : v.replace(/^(\w+?)(ies|es|s)$/, (_, stem: string, e: string) => (e === 'ies' ? `${stem}y` : e === 'es' && /(sh|ch|x|ss)$/.test(stem) ? stem : e === 'es' ? `${stem}e` : stem)))
        act = lower(act).replace(/^\w+/, verb)
        act = act.replace(/, (but|and) it (misses|’s too slow)( the chance)?/, (_, a, v, c) => (v === 'misses' ? `, ${a} ${verb('misses')}${c}` : `, ${a} it’s too slow`))
        act = act.replace(/, and (wins|forks)\b/, (_, v) => `, and ${verb(v)}`)
        return `${upper(who)} ${act}${end}`
      }
      return `${upper(inside(body))}${end}`
    }
    /** "your opponent" opens the first row; after that it's "they". */
    const subject = (i: number) => (named ? name(me) : isYou(me) ? 'you' : row.key === 'idea' && i === 0 ? 'your opponent' : 'they')
    const singular = (i: number) => named || subject(i) === 'your opponent'
    /** "the knight guards h7": one of the side that mates. */
    const guard = (s: string) => inside(s).replace(/^the /, `${whose(row.key === 'loses' ? them : me)} `)
    const landing = (token: string) => find(token).played?.move.to ?? token.replace(/[+#]|=.$/g, '').slice(-2)
    const mateWith = (token: string) => ` with the ${NAMES[typeOf(find(token).san)]} on ${landing(token)}`

    // Said twice: "it's checkmate. White has mate in 1."
    const text = row.text
      .split(/(?<=[.!?]) (?=\S)/)
      .filter((t, i, all) => !(i > 0 && /\bhas? (?:mate|.* mate) in \d/.test(t) && /mate/.test(all[i - 1])))
      .map(sentence)
      .join(' ')
    const label = row.key === 'move' ? `${upper(whose(me))} move` : plainLabel(row.label, find)
    return { ...row, label, text }
  }

  /** "If 23…dxe5" → "If they take". */
  const plainLabel = (label: string, find?: (t: string) => { played: Played | null; side: Side; san: string }): string => {
    const x = label.match(re('^If (MOVE)$'))
    if (!x) return label
    const c: Side = find ? find(x[1]).side : /^\d+\./.test(x[1]) ? 'w' : 'b'
    return `If ${name(c)} ${x[1].includes('x') ? conj('take', named) : named ? 'doesn’t' : 'don’t'}`
  }

  return { ...told, rows: told.rows.map(wordRow), lines: told.lines.map((l) => ({ ...l, label: plainLabel(l.label) })) }
}
