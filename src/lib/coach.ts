import { Chess, type Square } from 'chess.js'
import { explainMove, lineWins, type CoachFacts, type ExplainInput } from './explain'
import type { Color } from './evaluation'
import { OPENING_IDEAS } from '../data/openingIdeas'
import { boardIdeas, NAMES } from './ideas'
import { eyesKing, headsForKing, pieceAt, shield, winsTime, type Shield } from './plans'
import { spoken, wayWords } from './spoken'
import { uciToMove } from './tree'

// The coach line under each move: a sentence or two in a coach's voice, made of the facts Explain finds
// (never a score, and no move numbers: the board shows the move). It talks to the player: their moves
// are "you", the other side's "your opponent". It praises a good move, says so when a move is a mistake,
// names the better one in words, and turns the opponent's mistake into what the player can take.
// For a game the player only watched (a famous game, a friend's), it names the sides instead.

type Cls = ExplainInput['cls']

/** A few ways to say each thing, picked by the move, so a long game doesn't repeat itself. */
const OPEN_MINE: Partial<Record<Cls, string[]>> = {
  brilliant: ['Legendary move!', 'What a shot!'],
  great: ['Clutch!', 'The only move, and you found it.'],
  inaccuracy: ['Not quite.', 'A small slip.'],
  mistake: ['Careful!', 'That’s a mistake.'],
  blunder: ['Ouch.', 'Oops, that’s a blunder.'],
  miss: ['So close!', 'You missed something.'],
}
const OPEN_THEIRS: Partial<Record<Cls, string[]>> = {
  brilliant: ['Wow, your opponent found a legendary move.'],
  great: ['Your opponent found the only move.'],
  inaccuracy: ['A small slip by your opponent.'],
  mistake: ['Your opponent made a mistake.'],
  blunder: ['Your opponent blundered!'],
  miss: ['Your opponent let you off the hook.'],
}
/** The same, for a game the player watched: by the side's name. */
const OPEN_SIDE: Partial<Record<Cls, ((side: string) => string)[]>> = {
  brilliant: [(s) => `A legendary move by ${s}!`, (s) => `What a shot by ${s}!`],
  great: [(s) => `${s} finds the only move.`],
  inaccuracy: [(s) => `A small slip by ${s}.`],
  mistake: [(s) => `${s} makes a mistake.`, (s) => `A mistake by ${s}.`],
  blunder: [(s) => `${s} blunders!`, (s) => `A blunder by ${s}.`],
  miss: [(s) => `${s} misses the chance.`],
}
const PRAISE: Partial<Record<Cls, string[]>> = {
  best: ['Very nice.', 'Solid.', 'Nice.', 'Good stuff.'],
  excellent: ['Nice.', 'Good move.', 'Solid.'],
  good: ['Fine.', 'Not bad.'],
}

/** A light word after the opponent's ordinary move, now and then. */
const QUIP_THEIRS = ['Not bad.', 'Fair enough.', 'Simple stuff.', '', 'Let’s see what you do next.', '', 'Solid from them.', '']
/** After their mistake hands you something. */
const CHANCE_THEIRS: Partial<Record<Cls, string[]>> = {
  blunder: ['Their loss, your gain.', 'Take it!'],
  mistake: ['Make them pay.', 'Don’t let it go.'],
}

const WRONG: readonly Cls[] = ['inaccuracy', 'mistake', 'miss', 'blunder']
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w'
const CLASSIC = ['e4', 'd4', 'c4', 'Nf3']
/** "Forks the king…", "Takes back…": a sentence that starts with what the move does. */
const startsWithVerb = (s: string) => /^[A-Z][a-z]+s\b/.test(s) && !/^(This|Its|Nothing)\b/.test(s)
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)
/** "Takes back the pawn" → "take back the pawn": the verb as "you" would say it. */
const yourVerb = (s: string) =>
  s.replace(/^(\w+?)(ies|es|s)\b/, (_, stem: string, end: string) => (end === 'ies' ? `${stem}y` : end === 'es' && /(sh|ch|x|ss)$/.test(stem) ? stem : end === 'es' ? `${stem}e` : stem))
/** An idea's sentence as a clause: "Develops the knight." → "develops the knight". */
const clause = (s: string) => lower(s.split(':')[0].replace(/\.$/, ''))

/**
 * A move in words, the way a coach says it: "take back the pawn", "take the knight with the queen",
 * "bring the queen out", "push the pawn", "castle". With "with check" when it is.
 */
export function moveWords(fen: string, uci: string, previous?: string): string {
  const chess = new Chess(fen)
  let m
  try {
    m = chess.move(uciToMove(uci))
  } catch {
    return uci
  }
  const name = (p: string) => ({ p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' })[p]!
  const check = chess.inCheck() ? ' with check' : ''
  if (m.isKingsideCastle() || m.isQueensideCastle()) return `castle${check}`
  if (m.captured) {
    // Which piece takes back is often the whole point.
    if (previous?.slice(2, 4) === m.to) return `take back the ${name(m.captured)} with ${m.piece === 'p' ? 'a pawn' : `the ${name(m.piece)}`}${check}`
    return `take the ${name(m.captured)}${m.piece === 'p' ? '' : ` with the ${name(m.piece)}`}${check}`
  }
  if (m.promotion) return `promote the pawn to a ${name(m.promotion)}${check}`
  return `${m.piece === 'p' ? 'push the pawn' : wayWords(m)}${check}`
}

/** "22.Qf5+ forces …g6" → "Qf5+ forces g6": no move numbers, which only beginners' eyes trip on. */
const plain = (s: string) => s.replace(/\b\d+(\.|…)(?=[KQRBNOa-h])/g, '').replace(/…(?=[KQRBNOa-h])/g, '')

/**
 * Who the line talks to. `mine`: the player made the move. `watching`: the player was neither side, so
 * the sides go by name; `side` made the move and `other` replies.
 */
interface Voice {
  mine: boolean
  watching: boolean
  side: string
  other: string
}

/** Explain says "your" to whoever moved: the player's own, the opponent's ("their"), or a side's. */
const owner = (v: Voice, text: string) =>
  v.mine ? text : v.watching ? text.replace(/\b[Yy]our\b/g, `${v.side}’s`) : text.replace(/\byour\b/g, 'their')

/** Clearly lost after the move (by three pawns or more, or getting mated): praise would ring false. */
function behind(input: ExplainInput): boolean {
  const s = input.reply.score
  const sign = input.fenBefore.split(' ')[1] === 'w' ? 1 : -1
  return s.type === 'mate' ? s.value * sign < 0 : s.value * sign <= -300
}

/**
 * The coach line for a reviewed move, talking to the player who has `you`'s pieces, or (`you` null) to
 * someone who watched the game. `opening` is the named line the move reaches, if it reaches one
 * ("Caro-Kann Defense: Advance Variation").
 */
export function coachLine(input: ExplainInput, you: Color | null, opening?: string): string | null {
  const line = factLine(input, you, opening)
  return line && spoken(line, input, you)
}

/** The line with its facts as they come: moves and squares still in it. */
function factLine(input: ExplainInput, you: Color | null, opening?: string): string | null {
  const facts = explainMove(input)?.coach
  if (!facts) return null
  const white = input.fenBefore.split(' ')[1] === 'w'
  const v: Voice = { mine: you === (white ? 'white' : 'black'), watching: you === null, side: white ? 'White' : 'Black', other: white ? 'Black' : 'White' }
  const ply = (Number(input.fenBefore.split(' ')[5]) || 1) * 2 + (white ? 0 : 1)
  const pick = <T,>(list?: T[]): T | '' => (list?.length ? list[ply % list.length] : '')
  const opener = (cls: Cls) => {
    const f = v.watching ? pick(OPEN_SIDE[cls]) : null
    return f ? f(v.side) : v.watching ? '' : pick((v.mine ? OPEN_MINE : OPEN_THEIRS)[cls])
  }
  const say = (...parts: (string | undefined | null | false)[]) => parts.filter(Boolean).join(' ')

  if (WRONG.includes(input.cls)) {
    const line = wrongLine(facts, input, v, pick, opener)
    return line && plain(line)
  }
  // "Classic" is said once a game, on the very first move, when it's one of the well-known ones.
  if (input.fenBefore.startsWith(START) && CLASSIC.includes(input.san)) {
    const centre = input.san === 'e4' || input.san === 'd4' ? ', straight for the centre' : ''
    return v.mine ? `A classic first move${centre}.` : `${v.watching ? 'White' : 'Your opponent'} opens with a classic${centre}.`
  }
  // An opening with a point worth telling: what it's for says more than what the move does.
  const purpose = opening && input.cls === 'book' ? OPENING_IDEAS[opening] : undefined
  if (purpose) return `This is the ${opening!.split(': ').pop()}. ${purpose}`
  const line = goodLine(facts, input, v, pick, opener, say)
  // A book move that reaches a named line says which.
  return plain(opening && input.cls === 'book' ? say(line, `This is the ${opening}.`) : (line ?? '')) || null
}

type Pick = <T>(list?: T[]) => T | ''

/** Whose pieces are whose, for a side: the mover's ("your", "their", "White’s") and the other's. */
const sides = (v: Voice, mover = true) => {
  const [a, b] = v.watching ? [`${v.side}’s`, `${v.other}’s`] : v.mine ? ['your', 'their'] : ['their', 'your']
  return mover ? { ours: a, theirs: b } : { ours: b, theirs: a }
}

/** Why the piece that could take doesn't: "it’s pinned to the queen", "your queen x-rays the queen on d7 behind it". */
function shieldWords(s: Shield, took: boolean, ours: string): string {
  if (s.absolute) return 'it’s pinned to the king'
  if (!took) return `it’s pinned to the ${NAMES[s.hits[0].target]}`
  const [a, b] = s.hits.map((h) => `${ours} ${NAMES[h.by]} x-rays ${pieceAt(h.target, h.at)}`)
  return `${a} behind it${b ? `, and ${b}` : ''}`
}

/** Every piece named by its square ("the knight on e5") really stands there now, not only later in the line. */
const standsThere = (fen: string, text: string) =>
  [...text.matchAll(/the ([a-h][1-8]) pawn|the (\w+) on ([a-h][1-8])/g)].every(([, pawn, name, at]) => {
    const p = new Chess(fen).get((pawn ?? at) as Square)
    return p && p.color === fen.split(' ')[1].replace(/./, (c) => (c === 'w' ? 'b' : 'w')) && NAMES[p.type] === (pawn ? 'pawn' : name)
  })

function afterMove(input: ExplainInput): string {
  const chess = new Chess(input.fenBefore)
  chess.move(uciToMove(input.uci))
  return chess.fen()
}

function wrongLine(facts: CoachFacts, input: ExplainInput, v: Voice, pick: Pick, open: (cls: Cls) => string): string | null {
  const { own, allows, chance, better, shot, mate, mates } = facts
  const { mine, watching } = v
  const fenAfter = afterMove(input)
  // "Now" only for what's there to take: a pawn that lands on d4 later in the line isn't.
  const now = !facts.gives || standsThere(fenAfter, facts.gives)
  const gives = facts.gives?.replace(/the [a-h][1-8] pawn/g, 'a pawn').replace(/the (\w+) on [a-h][1-8]/g, 'a $1')
  const cls = input.cls
  // A queen dropped in a game that's already lost costs little winning chance, so it can be a Slip, but never a small one.
  const openLine = open(cls)
  const opener = mate
    ? mine ? 'You had mate!' : watching ? `${v.side} missed mate!` : 'Your opponent missed mate!'
    : shot ? (mine ? 'You had a winning shot!' : watching ? `${v.side} missed a winning shot!` : 'Your opponent missed a winning shot!') : facts.givesLots ? openLine.replace('small slip', 'slip') : openLine
  // The better move in words: "Your better option was to take back the pawn, which…"
  // The square it guards is enough: "guards d5 against b4 Nd5 Nxd5" is a line to work out, not a reason.
  const point = better?.point
    ?.replace(/^(guards \w\d) against \d+[.…]+([KQRBN])\w\d[+#]?$/, (_, guards, piece) => `${guards}, where ${sides(v).theirs} ${NAMES[piece.toLowerCase() as 'n']} wants to go`)
    .replace(/^(guards \w\d) against .*/, '$1')
  const other = input.uci.slice(2, 4) === better?.uci.slice(2, 4) ? 'the other pawn' : 'a pawn'
  const words = better && moveWords(input.fenBefore, better.uci, input.previous).replace('with a pawn', `with ${other}`)
  // Said already by the words ("take back the pawn" / "take the a4 pawn" / "bring the knight to c3"):
  // no "which takes back", "which wins the a4 pawn", "which develops the knight" after it.
  const repeats = !point || /^(takes back|develops)/.test(point) || (point.startsWith('wins') && words?.startsWith('take') && point.includes(better!.uci.slice(2, 4)))
  const why = repeats ? '' : point.startsWith('then ') ? `: ${point.slice(5)}` : `, which ${point}`
  const betterText = words ? `${mine ? 'Your' : watching ? `${v.side}’s` : 'Their'} better option was to ${words}${why}.` : null
  // Their mistake is the player's chance, told as theirs to take: "You can win the knight on d5 now."
  // And how, when it's a tactic worth naming: "…now: Qxc3+ forks their king and rook."
  const how = allows?.match(/^(\S+) (forks|skewers|pins) ([^,.]+)/)
  const taker = watching ? v.other : 'You'
  const yours = !mine && (mates || gives) ? (mates ? `${taker} ${watching ? 'has' : 'have'} mate now!` : `${taker} can win ${gives} ${now ? 'now' : 'from here'}${how ? `: ${how[1]} ${how[2]} ${owner(v, how[3])}` : ''}.`) : null
  const theirs = mine && !own && (mates || gives) ? (mates ? 'That allows mate.' : `That hands them ${gives}.`) : null
  // The answer is a push or a jump they can't take, because of what stands behind: "You can push the pawn to e5 now:
  // the d6 pawn is pinned to the queen, so it can’t take."
  const held = !mates && input.reply.pv[0] ? shield(fenAfter, input.reply.pv[0], input.reply.pv[1]) : null
  if (held && !mate && !shot) {
    const { ours, theirs } = sides(v, false)
    const who = mine ? 'They' : watching ? v.other : 'You'
    const holder = pieceAt(held.takerType, held.taker)
    const time = winsTime(fenAfter, input.reply.pv)
    const took = new Chess(fenAfter).get(input.reply.pv[0].slice(2, 4) as Square) !== undefined
    const next = time ? `${time === held.taker ? 'Taking that pawn' : 'Taking'} next would hit ${theirs} queen too.` : gives ? `That wins ${owner(v, gives)}.` : null
    return [opener, `${who} can ${moveWords(fenAfter, input.reply.pv[0], input.uci)} now, and ${holder} can’t take${took ? ' back' : ''}: ${shieldWords(held, took, ours)}.`, next].filter(Boolean).join(' ')
  }
  if (yours) return [opener, own && owner(v, own), yours, !watching && pick(CHANCE_THEIRS[cls])].filter(Boolean).join(' ')
  // What was missed, said as missed (unless the opener already says it): "They missed dxe5, which wins the e5 pawn."
  const missed = chance && !shot && !mate ? missedWords(chance, mine ? 'You' : watching && !opener ? v.side : 'They') : chance
  // At most two facts after the opener: what was there (or what it allows), and what the move did.
  const parts = missed ? [missed, own] : own ? [own, allows ? `Now ${allows}` : betterText] : [theirs ?? (allows ? `Now ${allows}` : null), betterText]
  // Explain says "your" to whoever moved; on the opponent's move, those pieces are theirs.
  const body = parts.filter((x): x is string => Boolean(x)).map((x) => owner(v, x))
  return body.length ? [opener, ...body].filter(Boolean).join(' ') : null
}

/** "2.dxe5 wins the e5 pawn." → "You missed 2.dxe5, which wins the e5 pawn." */
function missedWords(chance: string, who: string): string {
  const m = chance.match(/^(\S+?)(,)? (.*)$/)
  if (!m) return chance
  const [, move, comma, rest] = m
  who = `${who} missed`
  return comma ? `${who} ${move}, and ${rest.replace(/^then /, '')}` : `${who} ${move}, which ${rest}`
}

function goodLine(facts: CoachFacts, input: ExplainInput, v: Voice, pick: Pick, open: (cls: Cls) => string, say: (...p: (string | undefined | null | false)[]) => string): string | null {
  const { idea, also } = facts
  const { mine, watching } = v
  if (!idea) return null
  const told = plan(idea, input, v)
  if (told) return say(open(input.cls), told, (mine || watching) && !open(input.cls) && !behind(input) ? pick(PRAISE[input.cls]) : '')
  if (idea === 'Checkmate.') return mine ? 'Checkmate! Well played.' : 'Checkmate.'
  // Lost anyway: no "Nice." on top of "nothing saves the king".
  const lost = /^(Nothing saves|Takes the \w+, but nothing saves)/.test(idea) || behind(input)
  // "7.Bxf7+ gives up the bishop…" is told as what you do: "You give up the bishop…".
  // The first sentence is the idea; what follows in Explain (where it leaves things) isn't for the coach.
  let text = idea.split('. ')[0].replace(/\.$/, '').replace(/^\S*\d\S* (?=[a-z]+s\b)/, '').replace(/^[a-z]/, (c) => c.toUpperCase())
  if (watching) text = owner(v, text)
  // A capture is often more than a capture: "takes back the pawn and develops the knight".
  if (/^Takes (back )?the [^,:]+$/.test(text) && !also) {
    const kind = (t: string) => t.split(' ')[0]
    const [more] = boardIdeas(input.fenBefore, input.uci, input.reply.pv).filter((i) => i.weight >= 6 && kind(i.text) !== 'Takes' && kind(i.text) !== 'Saves')
    if (more) text += ` and ${clause(more.text)}`
  }
  const verb = startsWithVerb(text)
  const opener = open(input.cls)
  // After "Your opponent found the only move.", it's "They get out of check", not "Your opponent" twice.
  const them = opener ? 'They' : watching ? v.side : 'Your opponent'
  if (verb) text = mine || opener ? `${mine ? 'You' : them} ${yourVerb(lower(text)).replace(/ and (\w+?)(ies|es|s)\b/, (m) => ` and ${yourVerb(m.slice(5))}`)}` : `${them} ${lower(text)}`
  // A quip only after a plain move of theirs: not after "…but Nxg4 still wins the bishop".
  const plainMove = !also && !/\b(but|wins|mate)\b/.test(text) && input.cls !== 'forced'
  // Watching, a good move is praised whoever made it; the quips talk to a player.
  const praise = (mine || watching) && !opener && !lost ? pick(PRAISE[input.cls]) : !mine && !watching && !opener && plainMove ? pick(QUIP_THEIRS) : ''
  return say(opener, `${text}.`, also, praise)
}

/** Said when nothing on the board stands out: anything a player would say about the move is better. */
const NOTHING = /^(No tactic here|A sensible move|A well-known opening move)/

/** What the move is for, in a player's words, when there's a plan to tell: null leaves the line to the move's own idea. */
function plan(idea: string, input: ExplainInput, v: Voice): string | null {
  const { fenBefore, uci, reply } = input
  const { mine, watching } = v
  const { ours, theirs } = sides(v)
  const who = mine ? 'You' : watching ? v.side : 'Your opponent'
  const verb = (s: string) => (mine ? s : `${s}s`)
  if (reply.score.type === 'mate' || input.cls === 'forced') return null
  const chess = new Chess(fenBefore)
  const m = chess.move(uciToMove(uci))
  const held = shield(fenBefore, uci, reply.pv[0])
  if (held) {
    const back = m.captured && idea.startsWith('Takes back') || (m.captured && input.previous?.slice(2, 4) === m.to)
    const did = back ? `${verb('take')} back ${m.captured === 'p' ? 'the pawn' : `the ${NAMES[m.captured!]}`}` : m.captured ? `${verb('take')} ${pieceAt(m.captured, m.to)}` : m.piece === 'p' ? `${mine ? 'push' : 'pushes'} the pawn` : `${verb('bring')} the ${NAMES[m.piece]} in`
    // The rook that took the knight walks away with it, too.
    const free = m.captured && m.captured !== 'p' && lineWins(fenBefore, [uci, ...reply.pv]) ? ` So the ${NAMES[m.captured]} is free!` : ''
    return `${who} ${did}, and ${pieceAt(held.takerType, held.taker)} can’t take${m.captured && !back ? ' back' : ''}: ${shieldWords(held, Boolean(m.captured), ours)}.${free}`
  }
  // From here on, only where there's nothing better to say about the move, and it isn't a lost game.
  const [top] = boardIdeas(fenBefore, uci, reply.pv)
  if (!NOTHING.test(idea) && !(top && top.text === idea && top.weight <= 7)) return null
  if (behind(input)) return null
  const weak = eyesKing(fenBefore, uci)
  if (weak) return `The ${NAMES[m.piece]} eyes a pawn that only ${theirs} king guards.${weak.mate ? ` If ${ours} queen ever lands there, it’s mate.` : ''}`
  const heads = headsForKing(fenBefore, uci, reply.pv)
  if (heads) {
    const why = !mine && !watching ? 'Keep an eye on it.' : heads.closer ? 'The more pieces near the king, the better the attack.' : 'An attack needs numbers.'
    if (heads.closer) return `${who} ${verb('bring')} the knight closer to ${theirs} king. ${why}`
    return `${who} ${verb('bring')} the knight over to the ${heads.wing}, where ${theirs} king ${heads.castled ? 'lives' : 'will probably castle'}. ${why}`
  }
  return null
}

/** The coach's face for a moment. */
export type RookMood = 'neutral' | 'pleased' | 'proud' | 'ouch' | 'shocked' | 'thinking'

/**
 * How the coach reacts to a move, as the player's coach: proud of their legendary or clutch move,
 * pleased with a good one, wincing at their mistake, thinking over a chance they missed, and wide-eyed
 * when the opponent blunders (or finds something legendary). The opponent's ordinary moves get no face.
 * Watching a game (`mine` null), it's on no one's side: wide-eyed at the big moments, nothing else.
 */
export function coachMood(cls: Cls, mine: boolean | null, mates = false): RookMood {
  if (mine === null) return mates || ['brilliant', 'great', 'mistake', 'blunder', 'miss'].includes(cls) ? 'shocked' : 'neutral'
  if (mates) return mine ? 'proud' : 'ouch'
  if (mine) {
    if (cls === 'brilliant' || cls === 'great') return 'proud'
    if (cls === 'mistake' || cls === 'blunder') return 'ouch'
    if (cls === 'inaccuracy' || cls === 'miss') return 'thinking'
    return cls === 'forced' ? 'neutral' : 'pleased'
  }
  if (cls === 'blunder' || cls === 'mistake' || cls === 'miss' || cls === 'brilliant' || cls === 'great') return 'shocked'
  if (cls === 'inaccuracy') return 'pleased'
  return 'neutral'
}

/**
 * The coach's word on the whole game, for the top of the summary: one line, by the result and how it
 * ended, said to the player (`you`), or to someone who watched it (null). Its face goes with it.
 */
export function gameQuip(
  result: string | undefined,
  termination: string | undefined,
  you: Color | null,
  /** The player's own legendary move (watching, either side's), in SAN. */
  legendary?: string,
): { line: string; mood: RookMood } {
  const told = gameLine(result, termination, you)
  return { line: legendary ? `${told.line} And ${legendary} was legendary!` : told.line, mood: told.mood }
}

/** The coach's word split for a bold first line: its first sentence, then the rest ("They resigned", "Well played!"). */
export function splitQuip(line: string): { title: string; rest: string } {
  const end = line.indexOf('. ')
  return end < 0 ? { title: line.replace(/\.$/, ''), rest: '' } : { title: line.slice(0, end), rest: line.slice(end + 2) }
}

function gameLine(result: string | undefined, termination: string | undefined, you: Color | null): { line: string; mood: RookMood } {
  const how = (termination ?? '').toLowerCase()
  if (you === null && (result === '1-0' || result === '0-1')) {
    const [winner, loser] = result === '1-0' ? ['White', 'Black'] : ['Black', 'White']
    if (how.includes('checkmate')) return { line: `${winner} wins by checkmate. Let’s see how.`, mood: 'pleased' }
    if (how.includes('resign')) return { line: `${loser} resigned. Let’s see why.`, mood: 'pleased' }
    if (how.includes('time')) return { line: `${winner} wins on time. Let’s see how it went.`, mood: 'pleased' }
    return { line: `${winner} wins. Let’s see how.`, mood: 'pleased' }
  }
  const won = result === (you === 'white' ? '1-0' : '0-1')
  const lost = result === (you === 'white' ? '0-1' : '1-0')
  if (won) {
    if (how.includes('checkmate')) return { line: 'Checkmate, and a pretty one. Nice job!', mood: 'proud' }
    if (how.includes('resign')) return { line: 'They resigned. Well played!', mood: 'proud' }
    if (how.includes('time')) return { line: 'You won on time. A win’s a win!', mood: 'pleased' }
    return { line: 'A win. Nice job!', mood: 'proud' }
  }
  if (lost) {
    if (how.includes('checkmate')) return { line: 'Checkmated, ouch. Let’s see where it went wrong.', mood: 'ouch' }
    if (how.includes('time')) return { line: 'Lost on time. Let’s see where the minutes went.', mood: 'ouch' }
    return { line: 'A tough one. Let’s see where it slipped.', mood: 'ouch' }
  }
  if (result === '1/2-1/2') return { line: 'A draw. Let’s see who let it go.', mood: 'thinking' }
  return { line: 'Let’s go through the game.', mood: 'neutral' }
}
