import { Chess, type PieceSymbol, type Square } from 'chess.js'
import { explainMove, lineWins, type CoachFacts, type ExplainInput, type ExplainRow, type Explanation } from './explain'
import type { Color } from './evaluation'
import { OPENING_IDEAS } from '../data/openingIdeas'
import { inWords } from './explainWords'
import { boardIdeas, NAMES } from './ideas'
import { eyesKing, headsForKing, pieceAt, pilesOnPin, shield, winsTime, type Shield } from './plans'
import { GIFT, OUCH, quiet, short, type Who } from './quips'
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
  inaccuracy: ['A small slip.', 'Not quite.'],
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
const WRONG: readonly Cls[] = ['inaccuracy', 'mistake', 'miss', 'blunder']
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w'
const CLASSIC = ['e4', 'd4', 'c4', 'Nf3']
/** "Forks the king…", "Takes back…": a sentence that starts with what the move does. */
const startsWithVerb = (s: string) => /^[A-Z][a-z]+s\b/.test(s) && !/^(This|Its|Nothing)\b/.test(s)
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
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
  you: Color | null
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
  const facts = explainMove(input)?.coach
  if (!facts) return null
  const v = voiceOf(input, you)
  // By the move number, so neither side's lines come round to the same one twice in a row.
  const turn = Number(input.fenBefore.split(' ')[5]) || 1
  const pick: Pick = (list) => (list?.length ? list[turn % list.length] : '')
  const opener = (cls: Cls) => {
    const f = v.watching ? pick(OPEN_SIDE[cls]) : null
    return f ? f(v.side) : v.watching ? '' : pick((v.mine ? OPEN_MINE : OPEN_THEIRS)[cls])
  }
  if (WRONG.includes(input.cls)) return wrongLine(facts, input, v, pick, opener)
  // "Classic" is said once a game, on the very first move, when it's one of the well-known ones.
  if (input.fenBefore.startsWith(START) && CLASSIC.includes(input.san)) {
    const centre = input.san === 'e4' || input.san === 'd4' ? ', straight for the centre' : ''
    return v.mine ? `A classic first move${centre}.` : `${v.watching ? 'White' : 'Your opponent'} opens with a classic${centre}.`
  }
  // An opening with a point worth telling: what it's for says more than what the move does.
  const named = input.cls === 'book' ? opening : undefined
  if (named && OPENING_IDEAS[named]) return `This is the ${named.split(': ').pop()}. ${OPENING_IDEAS[named]}`
  const line = goodLine(facts, input, v, pick, opener, Boolean(named))
  // A book move that reaches a named line says which.
  return [line, named && `This is the ${named}.`].filter(Boolean).join(' ') || null
}

function voiceOf(input: ExplainInput, you: Color | null): Voice {
  const white = input.fenBefore.split(' ')[1] === 'w'
  return { you, mine: you === (white ? 'white' : 'black'), watching: you === null, side: white ? 'White' : 'Black', other: white ? 'Black' : 'White' }
}

type Pick = <T>(list?: readonly T[]) => T | ''

/** Whose pieces are whose, for a side: the mover's ("your", "their", "White’s") and the other's. */
const sides = (v: Voice, mover = true) => {
  const [a, b] = v.watching ? [`${v.side}’s`, `${v.other}’s`] : v.mine ? ['your', 'their'] : ['their', 'your']
  return mover ? { ours: a, theirs: b } : { ours: b, theirs: a }
}

/** "their d6 pawn": the square is worth saying in Explain, when the whole point is about that one pawn or piece. */
const pieceOf = (whose: string, type: PieceSymbol, at: Square) => `${whose} ${at} ${NAMES[type]}`

/** "their d6 pawn can’t take it, because it’s pinned to the queen", or what an x-ray would cost them. For Explain. */
function shieldWords(s: Shield, took: boolean, ours: string, theirs: string): string {
  if (s.absolute || !took) return `${upper(pieceOf(theirs, s.takerType, s.taker))} can’t take ${took ? 'back' : 'it'}, because it’s pinned to the ${s.absolute ? 'king' : NAMES[s.hits[0].target]}.`
  const [a, b] = s.hits.map((h) => `${ours} ${NAMES[h.by]} x-rays ${theirs} ${NAMES[h.target]}`)
  return `${upper(theirs)} ${NAMES[s.takerType]} can’t take: ${a} behind it${b ? `, and ${b}` : ''}.`
}

/** The pawn or piece that can't take falls next: "You can win the pawn on d6, and attack their queen too." */
function takerFalls(s: Shield, fen: string, line: string[], who: string, theirs: string): string {
  if (line[2]?.slice(2, 4) !== s.taker || !lineWins(fen, line)) return ''
  return ` ${who} can win the ${NAMES[s.takerType]} on ${s.taker}${winsTime(fen, line) === s.taker ? `, and attack ${theirs} queen too` : ''}.`
}

function afterMove(input: ExplainInput): string {
  const chess = new Chess(input.fenBefore)
  chess.move(uciToMove(input.uci))
  return chess.fen()
}

/** The thing itself, for a short line: "a knight and a pawn" is a knight, and few beginners know what "the exchange" is. */
const prize = (what: string) =>
  what.replace(/the [a-h][1-8] pawn/g, 'a pawn').replace(/the (\w+) on [a-h][1-8]/g, 'a $1').replace(/\ba pawn and a pawn\b/, 'two pawns').replace(/^(a (?:queen|rook|bishop|knight)) and (?:a pawn|\w+ pawns)$/, '$1').replace(/^the exchange$/, 'a rook for a smaller piece')

function wrongLine(facts: CoachFacts, input: ExplainInput, v: Voice, pick: Pick, open: (cls: Cls) => string): string | null {
  const { own, chance, better, shot, mate, mates } = facts
  const { mine, watching } = v
  const cls = input.cls as 'inaccuracy' | 'mistake' | 'miss' | 'blunder'
  const say = (...parts: (string | undefined | null | false)[]) => parts.filter(Boolean).join(' ')
  const taker = watching ? v.other : mine ? 'They' : 'You'
  const gives = facts.gives && prize(facts.gives)

  // A mate or a win that was there, and gone.
  const missedWin = chance?.match(/\bwins ([^.]+)/)?.[1]
  if (mate) return mine ? 'You had checkmate! So close!' : watching ? `${v.side} missed checkmate!` : `Your opponent missed checkmate. ${pick(GIFT.missed)}`
  if (mates) return mine ? `That allows checkmate. ${pick(OUCH.mate)}` : watching ? `${v.side} allows checkmate.` : `You have checkmate now. ${pick(GIFT.mate)}`
  if (!mine && !watching && shot) return `Your opponent missed a winning shot. ${pick(GIFT.missed)}`
  if (missedWin) {
    const what = prize(missedWin)
    if (shot) return mine ? `You had a winning shot! You could win ${what}.` : `${v.side} had a winning shot: ${what}.`
    return say(`${mine ? 'You' : watching ? v.side : 'Your opponent'} missed a chance to win ${what}.`, !watching && pick(mine ? OUCH.miss : GIFT.missed))
  }

  // What it costs: that's the whole story.
  if (gives && !shot) {
    if (!mine) {
      if (watching) return `${open(cls)} ${taker} can win ${gives}.`
      const [name] = { inaccuracy: ['A small slip'], mistake: ['Mistake'], miss: ['Slip'], blunder: ['Blunder'] }[cls]
      return say(`${facts.givesLots && cls === 'inaccuracy' ? 'A slip' : name} by your opponent, you can win ${gives}.`, cls !== 'inaccuracy' && pick(cls === 'blunder' ? GIFT.blunder : GIFT.mistake))
    }
    const at = facts.gives!.match(/\b([a-h][1-8])\b/)?.[1] as Square | undefined
    const after = new Chess(afterMove(input))
    const taken = at && input.reply.pv[0]?.slice(2, 4) === at
    const text = own?.includes('where it can be taken') && /^a /.test(gives)
      ? `You just gave away ${gives}.`
      : taken && at !== input.uci.slice(2, 4) && !after.attackers(at, input.fenBefore.split(' ')[1] as 'w' | 'b').length && /^a \w+$/.test(gives)
        ? `You left ${gives} undefended.`
        : `You are about to lose ${gives}.`
    return `${text} ${pick(OUCH[cls])}`
  }

  // Nothing falls: what was better, in a few words.
  const bestUci = better?.uci ?? input.best.pv[0]
  const other = input.uci.slice(2, 4) === bestUci?.slice(2, 4) ? 'the other pawn' : 'a pawn'
  const words = bestUci && moveWords(input.fenBefore, bestUci, input.previous).replace('with a pawn', `with ${other}`)
  const point = better?.point?.replace(/^(guards \w\d) against .*/, '$1')
  // Said already by the words: no "which takes back", "which wins the a4 pawn", "which develops the knight" after it.
  const repeats = !point || /^(takes back|develops|castles|then |brings )/.test(point) || (point.startsWith('wins') && words?.startsWith('take') && point.includes(bestUci.slice(2, 4)))
  const why = repeats || (!mine && !watching) ? '' : `, which ${point}`
  const whose = mine ? 'Your' : watching ? `${v.side}’s` : 'Their'
  const opener = shot ? (mine ? 'You had a winning shot!' : `${v.side} missed a winning shot!`) : open(cls)
  if (words)
    return say(opener, spoken(plain(owner(v, `${whose} better option was to ${words}${why.replace(/, and wins .*/, '').replace('wins the exchange', 'wins a rook for a smaller piece')}.`)), input, v.you).replace(/bring the rook \w+(?: with check)?, which takes the (open|half-open) file/, (_, kind) => `bring the rook to ${kind === 'open' ? 'an open' : 'a half-open'} file`).replace(/, which (attacks|kicks|challenges) (\S+) (?:undefended )?(\w+)(?: to open lines)?\./, ', which $1 $2 $3.'))
  return opener || null
}

/** "Getting ready for a kingside attack. I see!": what the player's up to, when the plan is the point, and why in full (for Explain). */
interface Plan {
  short: string | null
  long: string
}

function goodLine(facts: CoachFacts, input: ExplainInput, v: Voice, pick: Pick, open: (cls: Cls) => string, named: boolean): string | null {
  const { idea, also } = facts
  const { mine, watching } = v
  if (!idea) return null
  if (idea === 'Checkmate.') return mine ? 'Checkmate! Well played.' : 'Checkmate.'
  const who: Who = mine ? 'mine' : watching ? 'watched' : 'theirs'
  // Losing anyway: no jokes at the player's expense. And a legendary move gets its cheer at the end.
  const lost = /nothing saves/i.test(idea) || behind(input)
  const legendary = input.cls === 'brilliant'
  const opener = legendary && mine ? '' : open(input.cls)
  const end = (quips: readonly string[]) => (legendary && mine ? 'Legendary!!' : opener || named || (mine && lost) ? '' : pick(quips))
  const say = (...parts: string[]) => parts.filter(Boolean).join(' ')

  const plan = planOf(idea, input, v, pick)
  if (plan?.short) return say(opener, plan.short, legendary && mine ? 'Legendary!!' : '')
  const them = opener ? 'They' : watching ? v.side : 'Your opponent'
  if (/^(\S+ )?gives up the/i.test(idea)) {
    const piece = idea.match(/gives up the (\w+)/i)![1]
    const s = mine || them === 'They' ? '' : 's'
    if (also?.includes('mate either way')) return say(opener, `${mine ? 'You' : them} sacrifice${s} the ${piece}. Take it or not, it’s mate!`, end([]))
    if (lost) return say(opener, `${mine ? 'You' : them} give${s} up the ${piece}.`, end(['Desperate times!']))
    return say(opener, `${mine ? 'You' : them} sacrifice${s} the ${piece}, and it works.`, end(['Brave!', 'Spicy!']))
  }
  if (NOTHING.test(idea)) return named ? null : opener && !legendary ? opener : say(opener, pick(quiet(who, ['best', 'great', 'brilliant'].includes(input.cls))) as string)

  let text = idea.split('. ')[0].replace(/\.$/, '').replace(/^\S*\d\S* (?=[a-z]+s\b)/, '').replace(/^[a-z]/, (c) => c.toUpperCase())
  if (watching) text = owner(v, text)
  // A capture that's also a tactic: "takes a pawn and forks your king and rook". Anything less is Explain's.
  if (/^Takes (back )?the [^,:]+$/.test(text) && !also) {
    const [more] = boardIdeas(input.fenBefore, input.uci, input.reply.pv).filter((i) => /^Forks /.test(i.text))
    if (more) text += ` and ${clause(more.text)}`
  }
  if (startsWithVerb(text)) text = mine || opener ? `${mine ? 'You' : them} ${yourVerb(lower(text)).replace(/ and (\w+?)(ies|es|s)\b/, (m) => ` and ${yourVerb(m.slice(5))}`)}` : `${them} ${lower(text)}`
  const plainText = spoken(plain(text), input, v.you)
  // After "The only move, and you found it.", the prize is enough.
  const two = opener && mine && plainText.match(/ forks? their two (\w+)s/)
  if (two) return say(opener, `They are about to lose a ${two[1]}.`)
  const take = short(plainText, who)
  return say(opener, take.text, end(take.quips))
}

/** Said when nothing on the board stands out: anything a player would say about the move is better. */
const NOTHING = /^(No tactic here|A sensible move|A well-known opening move)/

/** What the move is for, in a player's words, when there's a plan to tell. */
function planOf(idea: string, input: ExplainInput, v: Voice, pick: Pick): Plan | null {
  const { fenBefore, uci, reply } = input
  const { mine, watching } = v
  const { ours, theirs } = sides(v)
  const who = mine ? 'You' : watching ? v.side : 'Your opponent'
  const verb = (s: string) => (mine ? s : `${s}s`)
  const tail = (mineQuips: string[], theirQuips: string[]) => (watching || behind(input) ? '' : ` ${pick(mine ? mineQuips : theirQuips)}`.trimEnd())
  if (reply.score.type === 'mate' || input.cls === 'forced') return null
  const m = new Chess(fenBefore).move(uciToMove(uci))
  const back = m.captured && (idea.startsWith('Takes back') || input.previous?.slice(2, 4) === m.to)
  // One more attacker on a piece that can't move: said with a plain recapture, or a move with nothing bigger to it.
  const pile = back || NOTHING.test(idea) ? pilesOnPin(fenBefore, uci) : null
  if (pile && !behind(input) && !idea.includes(' wins ')) {
    const type = new Chess(fenBefore).get(pile)!.type
    const did = back ? `${verb('take')} back the ${NAMES[m.captured!]}` : `${verb('bring')} the ${NAMES[m.piece]} to ${m.to}`
    return {
      long: `${who} ${did}, adding one more attacker on ${theirs} pinned ${pile} ${NAMES[type]}.`,
      short: `${who} ${back ? `${did}, and ${verb('pile')}` : verb('pile')} up on ${theirs} pinned ${NAMES[type]}.${tail(['Poor thing!'], ['Careful!'])}`,
    }
  }
  const held = shield(fenBefore, uci, reply.pv[0])
  if (held) {
    const did = back ? `${verb('take')} back ${m.captured === 'p' ? 'the pawn' : `the ${NAMES[m.captured!]}`}` : m.captured ? `${verb('take')} ${pieceAt(m.captured, m.to)}` : m.piece === 'p' ? `${mine ? 'push' : 'pushes'} the pawn to ${m.to}` : `${verb('bring')} the ${NAMES[m.piece]} to ${m.to}`
    const line = [uci, ...reply.pv]
    const [they, wins] = [watching ? v.other : mine ? 'they' : 'you', watching ? `${v.side} wins` : mine ? 'you win' : 'they win']
    // Taking costs them the queen, and not taking leaves the piece that was captured gone for good.
    const either = held.hits.length && m.captured ? ` If ${they} take${watching ? 's' : ''}, ${wins} the ${NAMES[held.hits[0].target]}.${m.captured !== 'p' && lineWins(fenBefore, line) ? ` If ${they} do${watching ? 'es' : ''}n’t, ${wins} the ${NAMES[m.captured]} for free.` : ''}` : ''
    const long = `${who} ${did}. ${shieldWords(held, Boolean(m.captured), ours, theirs)}${either}${m.captured ? '' : takerFalls(held, fenBefore, line, mine ? 'You' : watching ? v.side : 'They', theirs)}`
    const target = held.hits[0] && NAMES[held.hits[0].target]
    const offers = target && (m.piece === 'r' || m.piece === 'q' || input.cls === 'brilliant')
    const short = offers ? `${who} ${verb('sacrifice')} the ${NAMES[m.piece]} to win ${theirs} ${target}.` : m.piece === 'p' && !m.captured ? `${who} ${mine ? 'push' : 'pushes'} the pawn, and ${watching ? v.other : mine ? 'they' : 'you'} can’t even take it.${tail(['Cheeky!'], ['Rude!'])}` : null
    return { long, short }
  }
  // From here on, only where there's nothing better to say about the move, and it isn't a lost game.
  const [top] = boardIdeas(fenBefore, uci, reply.pv)
  if (!NOTHING.test(idea) && !(top && top.text === idea && top.weight <= 7)) return null
  if (behind(input)) return null
  const weak = eyesKing(fenBefore, uci)
  if (weak) {
    const eyes = `The ${NAMES[m.piece]} eyes a pawn that only ${theirs} king guards.`
    return { long: `The ${NAMES[m.piece]} eyes ${pieceOf(theirs, 'p', weak.pawn)}, and only the king guards it.${weak.mate ? ` If ${ours} queen ever lands there, it’s mate.` : ''}`, short: `${eyes}${tail(['Nice!'], ['Careful!'])}` }
  }
  const heads = headsForKing(fenBefore, uci, reply.pv)
  if (heads) {
    const long = heads.closer
      ? `${who} ${verb('bring')} the knight closer to ${theirs} king, looking for a ${heads.wing} attack.`
      : `${who} ${verb('bring')} the knight over to the ${heads.wing}, looking for a ${heads.wing} attack.`
    const short = heads.closer
      ? `One more attacker near ${theirs} king.${tail(['I like it!', 'Ooh!'], ['Careful!'])}`
      : watching ? `${v.side} is getting ready for a ${heads.wing} attack.` : mine ? `Getting ready for a ${heads.wing} attack.${tail(['I see!'], [])}` : 'Getting ready to attack your king. Careful!'
    return { long, short }
  }
  return null
}

/**
 * The reason in full, for Explain: the pin or the x-ray behind a move that can't be taken, the plan behind a quiet one.
 * Null when Explain's own rows say it all.
 */
export function reasonFor(input: ExplainInput, you: Color | null, facts = explainMove(input)?.coach): string | null {
  if (!facts) return null
  const v = voiceOf(input, you)
  if (!WRONG.includes(input.cls)) {
    const plan = facts.idea ? planOf(facts.idea, input, v, () => '') : null
    return plan && plan.long
  }
  // The answer is a push or a jump they can't take, because of what stands behind it.
  const fenAfter = afterMove(input)
  const [answer, next] = input.reply.pv
  const held = !facts.mates && !facts.mate && !facts.shot && answer ? shield(fenAfter, answer, next) : null
  if (!held) return null
  const { ours, theirs } = sides(v, false)
  const who = v.mine ? 'They' : v.watching ? v.other : 'You'
  const m = new Chess(fenAfter).move(uciToMove(answer))
  const did = m.captured ? `take ${pieceAt(m.captured, m.to)}` : m.piece === 'p' ? `push the pawn to ${m.to}` : `bring the ${NAMES[m.piece]} to ${m.to}`
  return `${who} can ${did}. ${shieldWords(held, Boolean(m.captured), ours, theirs)}${takerFalls(held, fenAfter, input.reply.pv, who, theirs)}`
}

/** Explain's rows in words, with the reason in full on top, in place of a first row that had nothing to say. */
export function explainFor(input: ExplainInput, you: Color | null): Explanation | null {
  const raw = explainMove(input)
  if (!raw) return null
  const told = inWords(raw, input, you)
  const why = reasonFor(input, you, raw.coach)
  if (!why) return told
  const [first, ...rest] = told.rows
  const row: ExplainRow = { key: 'idea', label: 'The idea', text: why, shapes: first?.shapes ?? [], play: first?.play }
  return { ...told, rows: first?.key === 'idea' ? [{ ...first, text: why }, ...rest] : [...told.rows, { ...row, key: 'why', label: 'Why it works', shapes: [], play: undefined }] }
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
