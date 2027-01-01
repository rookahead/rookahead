import { Chess, type PieceSymbol, type Square } from 'chess.js'
import { explainMove, lineWins, sacrifice, type CoachFacts, type ExplainInput, type ExplainRow, type Explanation } from './explain'
import { brilliantWasThere, SACRIFICES, type MoveClass } from './classify'
import type { Color } from './evaluation'
import { OPENING_IDEAS } from '../data/openingIdeas'
import { inWords } from './explainWords'
import { boardIdeas, NAMES } from './ideas'
import { activeQueen, aimsAtCastle, blocksGuard, busyPawn, clingsToPawn, eyesKing, gambit, guardsFromThere, headsForKing, inARow, leavesPawn, letItGo, longDiagonal, missedCheck, offersTrade, pawnChain, pawnHitsBack, pieceAt, piecesFirst, pilesOnPin, queenEats, roomForRook, shield, shortOfSquares, winsTime, type Shield } from './plans'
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
  legendary: ['Legendary!', 'How did you see that?'],
  brilliant: ['Brilliant move!', 'What a shot!'],
  great: ['Clutch!', 'The only move, and you found it.'],
  inaccuracy: ['A small slip.', 'Not quite.'],
  mistake: ['Careful!', 'That’s a mistake.'],
  blunder: ['Ouch.', 'Oops, that’s a blunder.'],
  miss: ['So close!', 'You missed something.'],
}
const OPEN_THEIRS: Partial<Record<Cls, string[]>> = {
  legendary: ['Wow, your opponent found a legendary move.'],
  brilliant: ['Wow, your opponent found a brilliant move.'],
  great: ['Your opponent found the only move.'],
  inaccuracy: ['A small slip by your opponent.'],
  mistake: ['Your opponent made a mistake.'],
  blunder: ['Your opponent blundered!'],
  miss: ['Your opponent let you off the hook.'],
}
/** The same, for a game the player watched: by the side's name. */
const OPEN_SIDE: Partial<Record<Cls, ((side: string) => string)[]>> = {
  legendary: [(s) => `A legendary move by ${s}!`, (s) => `Few would find that. ${s} did.`],
  brilliant: [(s) => `A brilliant move by ${s}!`, (s) => `What a shot by ${s}!`],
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
  // A cheeky opening the engine frowns at is still an opening: its name, and what it's about.
  if (WRONG.includes(input.cls) && opening && OPENING_IDEAS[opening] && !facts.mates && !facts.givesLots) return `The ${opening.split(': ').pop()}! ${OPENING_IDEAS[opening]}`
  if (WRONG.includes(input.cls)) return wrongLine(facts, input, v, pick, opener)
  // "Classic" is said once a game, on the very first move, when it's one of the well-known ones.
  if (input.fenBefore.startsWith(START) && CLASSIC.includes(input.san)) {
    const centre = input.san === 'e4' || input.san === 'd4' ? ', straight for the centre' : ''
    return v.mine ? `A classic first move${centre}.` : `${v.watching ? 'White' : 'Your opponent'} opens with a classic${centre}.`
  }
  // An opening with a point worth telling: what it's for says more than what the move does.
  const named = input.cls === 'book' ? opening : undefined
  if (opening && OPENING_IDEAS[opening] && !SACRIFICES.has(input.cls) && input.cls !== 'great') return `This is the ${opening.split(': ').pop()}. ${OPENING_IDEAS[opening]}`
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

  // A Brilliant move that was there: the biggest thing to tell, short of a mate, or a piece just lost.
  const legend = !mate && !mates && (shot || !gives || /pawn/.test(gives)) ? legendMissed(input) : null

  // A mate or a win that was there, and gone.
  const missedWin = chance?.match(/\bwins ([^.]+)/)?.[1]
  if (mate) return mine ? 'You had checkmate! So close!' : watching ? `${v.side} missed checkmate!` : `Your opponent missed checkmate. ${pick(GIFT.missed)}`
  if (mates) return mine ? `That allows checkmate. ${pick(OUCH.mate)}` : watching ? `${v.side} allows checkmate.` : `You have checkmate now. ${pick(GIFT.mate)}`
  if (legend) {
    if (!mine) return watching ? `${v.side} missed a brilliant move: a ${legend.piece} sacrifice.` : `Your opponent missed a brilliant move. ${pick(GIFT.missed)}`
    const had = `You had a brilliant move, a ${legend.piece} sacrifice!`
    if (legend.back) return `Don’t rush to take back. ${had}`
    const tail = shot ? pick(['It looks crazy, but it wins.', 'It looks like a gift, but it wins.']) : legend.check ? checksFirst(input.fenBefore) : 'It looks crazy, but it works.'
    return `${had} ${tail}`
  }
  if (!mine && !watching && shot) return `Your opponent missed a winning shot. ${pick(GIFT.missed)}`
  const gift = shot && input.best.pv[0] ? sacrifice(input.fenBefore, input.best.pv[0]) : null
  if (gift) return `${mine ? 'You' : v.side} missed a ${NAMES[gift.piece]} sacrifice! ${mine ? pick(['It looks crazy, but it wins.', 'It looks like a gift, but it wins.']) : 'It wins.'}`
  if (missedWin) {
    const what = prize(missedWin)
    if (shot) return mine ? `You had a winning shot! You could win ${what}.` : `${v.side} had a winning shot: ${what}.`
    return say(`${mine ? 'You' : watching ? v.side : 'Your opponent'} missed a chance to win ${what}.`, !watching && pick(mine ? OUCH.miss : GIFT.missed))
  }

  // What went wrong with it, when there's a story to tell.
  const story = shot ? null : wentWrong(input, v)
  // (Losing a piece is a bigger story than a pawn that needn't have been saved.)
  if (story && !(story.minor && gives && !/pawn/.test(gives))) return say(story.opens && open(cls), story.short, !watching && !mine && cls !== 'inaccuracy' && story.cheer)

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
  const said = bestUci && moveWords(input.fenBefore, bestUci, input.previous).replace('with a pawn', `with ${other}`).replace(/^bring the queen out$/, activeQueen(input.fenBefore, bestUci) ? 'bring the queen out to an active square' : '$&')
  const point = better?.point?.replace(/^(guards \w\d) against .*/, '$1')
  // Said already by the words: no "which takes back", "which wins the a4 pawn", "which develops the knight" after it.
  const repeats = !point || /^(takes back|develops|castles|then |brings )/.test(point) || (point.startsWith('wins') && said?.startsWith('take') && point.includes(bestUci.slice(2, 4)))
  // The same piece going the same way: only the square was wrong.
  const moved = new Chess(input.fenBefore).get(input.uci.slice(0, 2) as Square)!.type
  const words = repeats && moved !== 'p' && bestUci?.slice(0, 2) === input.uci.slice(0, 2) && said === moveWords(input.fenBefore, input.uci, input.previous) ? `${moved === 'k' ? 'move the king to' : `put the ${NAMES[moved]} on`} another square` : said
  const why = repeats || (!mine && !watching) ? '' : `, which ${point}`
  const whose = mine ? 'Your' : watching ? `${v.side}’s` : 'Their'
  // What they were up to, before what was better: a wrong move usually has an idea behind it.
  const plan = shot ? null : longDiagonal(input.fenBefore, input.uci)
  const { ours, theirs } = sides(v)
  const opener = plan ? '' : shot ? (mine ? 'You had a winning shot!' : `${v.side} missed a winning shot!`) : open(cls)
  if (words) {
    const better = spoken(plain(owner(v, `${plan ? 'The' : whose} better option was to ${words}${why.replace(/, and wins .*/, '').replace('wins the exchange', 'wins a rook for a smaller piece')}.`)), input, v.you).replace(/bring the rook \w+(?: with check)?, which takes the (open|half-open) file/, (_, kind) => `bring the rook to ${kind === 'open' ? 'an open' : 'a half-open'} file`).replace(/, which (attacks|kicks|challenges) (\S+) (?:undefended )?(\w+)(?: to open lines)?\./, ', which $1 $2 $3.')
    return plan ? `${upper(ours)} idea is a bishop aiming at ${theirs} ${NAMES[plan.target]}, but ${lower(better)}` : say(opener, better)
  }
  return (plan ? open(cls) : opener) || null
}

/** How far ahead the mover is by a score, in hundredths of a pawn; or the other side, with `mover` false. */
function ahead(score: ExplainInput['reply']['score'], input: ExplainInput, mover: boolean): number {
  const sign = (input.fenBefore.split(' ')[1] === 'w') === mover ? 1 : -1
  return sign * (score.type === 'mate' ? Math.sign(score.value) * 10000 : score.value)
}

/** Two pieces in words: "two bishops", or "knight and bishop". */
const pairWords = (a: PieceSymbol, b: PieceSymbol) => (a === b ? `two ${NAMES[a]}s` : `${NAMES[a]} and ${NAMES[b]}`)

/** "They can push the pawn to b5, which hits your queen and your c4 bishop at once." */
const hitBackWords = (back: NonNullable<ReturnType<typeof pawnHitsBack>>, v: Voice) =>
  `${v.watching ? v.other : v.mine ? 'They' : 'You'} can push the pawn to ${back.at}, which hits ${sides(v).ours} queen${back.also ? ` and ${sides(v).ours} ${back.also.square} ${NAMES[back.also.piece]} at once` : ''}.`

/** Said after a check that was missed, by the move number. */
const CHECKS_FIRST = ['Checks first, always!', 'Always look at your checks first!', 'Look for a check before anything else!']
const checksFirst = (fen: string) => CHECKS_FIRST[(Number(fen.split(' ')[5]) || 1) % 3]

/** The sacrifice that would have earned the Brilliant badge, had it been played. `back`: they took back instead. */
function legendMissed(input: ExplainInput): { piece: string; check: boolean; back: boolean } | null {
  const gift = input.best.pv[0] ? sacrifice(input.fenBefore, input.best.pv[0]) : null
  if (!gift || !brilliantWasThere(input.fenBefore, input.best)) return null
  return { piece: NAMES[gift.piece], check: gift.check, back: input.san.includes('x') && input.previous?.slice(2, 4) === input.uci.slice(2, 4) }
}

/** What went wrong with a mistake, in a player's words: short for the card, in full for Explain. `opens`: it wants "Careful!" in front. */
function wentWrong(input: ExplainInput, v: Voice): { short: string; long: string; opens: boolean; cheer?: string; minor?: boolean } | null {
  const { fenBefore, uci, best, reply } = input
  const { mine, watching } = v
  const { ours, theirs } = sides(v)
  const Ours = upper(ours)
  const they = watching ? v.other : mine ? 'they' : 'you'
  const They = upper(they)
  const s = watching ? 's' : ''
  // The piece could have stayed: taking it runs into a fork.
  const go = letItGo(fenBefore, uci, best.pv)
  if (go) {
    const m = new Chess(fenBefore).move(uciToMove(best.pv[0]))
    const could = `${mine ? 'You' : watching ? v.side : 'They'} could ${m.captured ? `take ${theirs} ${m.to} ${NAMES[m.captured]} with the ${NAMES[m.piece]}` : `play the ${NAMES[m.piece]} to ${m.to}`}`
    const [a, b] = go.hits
    return {
      opens: false,
      short: `${mine ? 'You' : watching ? v.side : 'They'} didn’t have to save the ${NAMES[go.piece]}! If ${they} take${s} it, ${ours} ${NAMES[go.by]} forks ${theirs} ${pairWords(a.piece, b.piece)}.`,
      long: `${could} and leave the ${NAMES[go.piece]} there. If ${they} take${s} it, ${ours} ${NAMES[go.by]} goes to ${go.to} and forks ${theirs} ${a.square} ${NAMES[a.piece]} and ${b.square} ${NAMES[b.piece]}.`,
    }
  }
  const saved = ahead(input.best.score, input, true) >= 50 ? clingsToPawn(fenBefore, uci, best.pv[0]) : null
  if (saved) {
    const [he, his] = watching ? [v.side, `${v.side}’s`] : mine ? ['You', 'your'] : ['They', 'their']
    return {
      minor: true,
      opens: false,
      short: mine ? 'You didn’t have to save that pawn. Let their queen eat, and get your pieces out!' : `${he} didn’t have to save that pawn. ${upper(his)} pieces needed the time more.`,
      long: `${upper(theirs)} queen wants the ${saved} pawn, but ${lower(he)} didn’t have to save it. While she’s busy taking it, ${watching ? he : lower(he)} could ${moveWords(fenBefore, best.pv[0], input.previous)}.`,
    }
  }
  const check = missedCheck(fenBefore, uci, best.pv[0], input.previous)
  if (check) {
    const [k, other] = check.hits
    const who = mine ? 'You' : watching ? v.side : 'They'
    // The engine's line when they take the piece anyway: mate says why the check is no gift.
    const take = check.gift ? input.bestTake : null
    const mate = take?.score.type === 'mate' && ahead(take.score, input, true) > 0 ? Math.abs(take.score.value) : 0
    return {
      minor: true,
      opens: false,
      cheer: 'Phew!',
      short: check.back && mine && !check.gift
        ? `Don’t rush to take back! Your ${NAMES[check.piece]} had a check that forks their ${pairWords(k.piece, other.piece)}.`
        : `${who} missed a ${check.gift ? `${NAMES[check.piece]} sacrifice with check, hitting` : `${NAMES[check.piece]} check that forks`} ${theirs} ${pairWords(k.piece, other.piece)}.${mine ? ` ${checksFirst(fenBefore)}` : ''}`,
      long: `${upper(ours)} ${NAMES[check.piece]} could go to ${check.to} with check, hitting ${theirs} king and ${other.square} ${NAMES[other.piece]} at once.${mate ? ` If ${they} take${s} the ${NAMES[check.piece]}, it’s mate in ${mate}.` : ''}${mine ? ` ${check.back ? 'Before you take back' : 'Before every move'}, look at your checks first.` : ''}`,
    }
  }
  const back = pawnHitsBack(fenBefore, uci, reply.pv[0])
  if (back) return { opens: true, short: `A pawn can hit ${ours} queen${back.also ? ` and ${NAMES[back.also.piece]} at once` : ''} now.`, long: hitBackWords(back, v) }
  const blocked = blocksGuard(fenBefore, uci, reply.pv[0])
  if (blocked)
    return {
      opens: true,
      cheer: 'Take it!',
      short: `${Ours} ${NAMES[blocked.by]} blocks ${ours} ${NAMES[blocked.guard]}, so nobody guards that ${NAMES[blocked.left]} now.`,
      long: `${Ours} ${NAMES[blocked.guard]} was guarding the ${blocked.at} ${NAMES[blocked.left]}, and now the ${NAMES[blocked.by]} is in the way. ${They} can take it.`,
    }
  const short = shortOfSquares(fenBefore, uci, best.pv[0])
  if (short)
    return {
      opens: true,
      cheer: 'Shoo!',
      short: `A pawn can kick ${ours} knight there, and it has few safe squares to go to.`,
      long: `On ${short.at}, a pawn can kick ${ours} knight, and it has very few safe squares. On ${short.better} it has better squares to jump to.`,
    }
  const eye = guardsFromThere(fenBefore, uci, best.pv[0], reply.pv[0])
  if (eye) {
    const what = eye.left === 'p' ? 'pawn' : NAMES[eye.left]
    return {
      opens: false,
      short: `${Ours} ${NAMES[eye.piece]} had a better square, one that also guards a loose ${what}.`,
      long: `On ${eye.better}, the ${NAMES[eye.piece]} guards ${ours} ${eye.at} ${what}. On ${uci.slice(2, 4)} it doesn’t, so ${theirs} ${NAMES[eye.by]} can come to ${eye.to} and attack it.`,
    }
  }
  const row = reply.pv[0] ? inARow(afterMove(input), reply.pv[0]) : null
  if (row) {
    const { front, back } = row
    return {
      opens: true,
      cheer: 'Take your pick!',
      short: `${Ours} ${pairWords(front.piece, back.piece)} are in a row, and ${theirs} ${NAMES[row.by]} can hit both.`,
      long: `${They} can bring the ${NAMES[row.by]} to ${row.to}. ${Ours} ${front.piece === back.piece ? `${front.square} and ${back.square} ${NAMES[back.piece]}s` : `${front.square} ${NAMES[front.piece]} and ${back.square} ${NAMES[back.piece]}`} are in a row and nobody guards them, so one of them falls.`,
    }
  }
  return null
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
  // Losing anyway: no jokes at the player's expense. And a brilliant move gets its cheer at the end.
  const lost = /nothing saves/i.test(idea) || behind(input)
  const gem = SACRIFICES.has(input.cls)
  const cheer = input.cls === 'legendary' ? 'Legendary!!!' : 'Brilliant!!'
  const opener = gem && mine ? '' : open(input.cls)
  const end = (quips: readonly string[]) => (gem && mine ? cheer : opener || named || (mine && lost) ? '' : pick(quips))
  const say = (...parts: string[]) => parts.filter(Boolean).join(' ')

  const plan = planOf(idea, input, v, pick)
  if (plan?.short) return say(opener, plan.short, gem && mine ? cheer : '')
  const them = opener ? 'They' : watching ? v.side : 'Your opponent'
  if (/^(\S+ )?gives up the/i.test(idea)) {
    const piece = idea.match(/gives up the (\w+)/i)![1]
    const s = mine || them === 'They' ? '' : 's'
    if (also?.includes('mate either way')) return say(opener, `${mine ? 'You' : them} sacrifice${s} the ${piece}. Take it or not, it’s mate!`, end([]))
    if (lost) return say(opener, `${mine ? 'You' : them} give${s} up the ${piece}.`, end(['Desperate times!']))
    return say(opener, `${mine ? 'You' : them} sacrifice${s} the ${piece}, and it works.`, end(['Brave!', 'Spicy!']))
  }
  if (NOTHING.test(idea)) return named ? null : opener && !gem ? opener : say(opener, pick(quiet(who, ['best', 'great', 'brilliant', 'legendary'].includes(input.cls))) as string)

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

/** With their threat known, a move that answers it: true and worth saying, so a plan goes beside it. */
const STOPS = /^Deals with /

/** What a quiet pawn step is for: room for the bishop, or a chain. */
function pawnPlan(input: ExplainInput, v: Voice, tail: (mine: string[], theirs: string[]) => string): Plan | null {
  const { mine, watching } = v
  const { theirs } = sides(v)
  const who = mine ? 'You' : watching ? v.side : 'Your opponent'
  const verb = (s: string) => (mine ? s : `${s}s`)
  const diagonal = longDiagonal(input.fenBefore, input.uci)
  if (diagonal) return { long: diagonalWords(diagonal, input, v), short: `${watching ? `${v.side} makes` : mine ? 'You make' : 'They make'} room for a bishop that aims at ${theirs} ${NAMES[diagonal.target]}.` }
  const chain = pawnChain(input.fenBefore, input.uci)
  if (chain)
    return {
      long: `${who} ${verb('connect')} the pawns: the one on ${chain.guard} guards the one on ${chain.front}.`,
      short: `${who} ${verb('connect')} the pawns into a chain.${tail(['Solid!'], ['Solid from them.', ''])}`,
    }
  return null
}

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
  const [top] = boardIdeas(fenBefore, uci, reply.pv)
  // A queen eating pawns while her army sleeps, and the other side better for it: no need to panic.
  const eats = reply.pv[0]?.slice(2, 4) !== m.to && ahead(reply.score, input, false) >= 70 ? queenEats(fenBefore, uci) : null
  if (eats) {
    const queen = `${watching ? `${v.side}’s` : mine ? 'Your' : 'Their'} queen`
    const prey = eats.eyes && NAMES[eats.eyes.piece]
    // A piece she can take next comes first: "let her eat" would be bad advice.
    const next = eats.eyes ? `, and now she eyes ${theirs} ${eats.eyes.square} ${prey} too` : ''
    return {
      long: `${queen} takes ${theirs} ${eats.at} pawn${next}. ${eats.eyes && !mine && !watching ? `Look after the ${prey} first, best with a move that brings a piece out. ` : ''}Most of ${watching ? `${v.side}’s other` : `${ours} other`} pieces are still at home, so ${watching ? `${v.other} doesn’t` : mine ? 'they don’t' : 'you don’t'} have to win the pawn back.`,
      short: watching
        ? `${queen} eats a pawn while the other pieces sleep.`
        : mine
          ? `Your queen eats a pawn${prey ? ` and eyes their ${prey}` : ''}, but your other pieces are still asleep. ${pick(['Careful!', 'Greedy!'])}`
          : prey
            ? `Their queen eats a pawn and eyes your ${prey}. Look after it, then get your pieces out!`
            : `Their queen is busy eating pawns. ${pick(['Let her! Get your pieces out.', 'Don’t panic, get your pieces out!'])}`,
    }
  }
  const busy = !behind(input) && /^(Pushes the passed pawn|Protects|Deals with|No tactic here|A sensible move)/.test(idea) ? busyPawn(fenBefore, uci) : null
  if (busy) {
    const { guards, opens } = busy
    return {
      long: `The pawn on ${m.to} does two jobs. It guards ${ours} ${guards.square} ${NAMES[guards.piece]}${busy.boxes ? `, which keeps ${theirs} king short of squares,` : ''} and it opens the line for ${ours} ${opens.square} ${NAMES[opens.piece]}, all the way to ${opens.onto}.${boardIdeas(fenBefore, uci, reply.pv).some((i) => /passed pawn/.test(i.text)) ? ' And it’s a passed pawn, close to queening.' : ''}`,
      short: `One little pawn, two jobs: it guards ${ours} ${NAMES[guards.piece]} and opens the line for ${guards.piece === opens.piece ? 'the other one' : `${ours} ${NAMES[opens.piece]}`}.${tail(['Lovely!'], ['Careful!'])}`,
    }
  }
  const offer = input.cls === 'book' || ahead(reply.score, input, true) >= -70 ? gambit(fenBefore, uci) : null
  if (offer)
    return {
      long: `${who} ${verb('give')} up a pawn on purpose: that’s the gambit. If ${watching ? `${v.other} takes` : mine ? 'they take' : 'you take'} on ${offer.at}, ${ours} ${NAMES[offer.piece]} takes back and comes out with the same move.`,
      short: `${who} ${verb('give')} up a pawn for fast development.${tail(['I like it!'], ['Careful!'])}`,
    }
  const first = /^Develops the /.test(idea) && ahead(reply.score, input, true) >= -70 ? piecesFirst(fenBefore, uci) : null
  if (first) {
    const down = first.pawns === 1 ? 'A pawn' : 'Two pawns'
    return {
      long: `${who} ${verb('bring')} out the ${NAMES[m.piece]}. ${down} down, but ${ours} pieces are coming out faster: that’s what a gambit is for.`,
      short: `${down} down, but ${ours} pieces are out first.${tail(['That’s the deal!'], ['Careful!'])}`,
    }
  }
  const leaves = (NOTHING.test(idea) || STOPS.test(idea) || Boolean(top && top.text === idea && top.weight <= 10)) && ahead(reply.score, input, true) >= 70 ? leavesPawn(fenBefore, uci) : null
  if (leaves)
    return {
      long: `${upper(theirs)} queen can take the ${leaves} pawn, but ${watching ? `${v.side} doesn’t` : mine ? 'you don’t' : 'they don’t'} have to save it. She would be busy eating while ${ours} pieces come out.`,
      short: watching ? `${v.side} leaves a pawn for the queen, and that’s fine.` : mine ? 'You leave that pawn to their queen, and that’s fine. Pieces first!' : 'They don’t mind if your queen takes that pawn. Careful what you eat!',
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
    const offers = target && (m.piece === 'r' || m.piece === 'q' || SACRIFICES.has(input.cls))
    const short = offers ? `${who} ${verb('sacrifice')} the ${NAMES[m.piece]} to win ${theirs} ${target}.` : m.piece === 'p' && !m.captured ? `${who} ${mine ? 'push' : 'pushes'} the pawn, and ${watching ? v.other : mine ? 'they' : 'you'} can’t even take it.${tail(['Cheeky!'], ['Rude!'])}` : null
    return { long, short }
  }
  // From here on, only where there's nothing better to say about the move, and it isn't a lost game.
  const aims = NOTHING.test(idea) || idea === 'Develops the bishop.' || (top?.text === idea && top.weight <= 7) ? aimsAtCastle(fenBefore, uci) : null
  if (aims && !behind(input) && !eyesKing(fenBefore, uci))
    return {
      long: `${who} ${verb('bring')} the bishop to ${m.to}, aiming at ${theirs} ${aims.pawn} pawn. ${aims.castled ? `It’s right beside ${theirs} king, so it’s a good target for an attack.` : `${upper(theirs)} king usually castles on that side, so it’s a good target for later.`}`,
      short: `${watching ? `${v.side}’s` : mine ? 'Your' : 'Their'} bishop aims at ${aims.castled ? `the pawn beside ${theirs} king` : `the pawn where ${theirs} king wants to castle`}.${tail(['Nice spot!', 'I like it!', ''], ['Careful!', ''])}`,
    }
  if (STOPS.test(idea) && !behind(input)) return pawnPlan(input, v, tail)
  if (!NOTHING.test(idea) && !(top && top.text === idea && top.weight <= 7)) return null
  if (behind(input)) return null
  const weak = eyesKing(fenBefore, uci)
  if (weak) {
    const eyes = `The ${NAMES[m.piece]} eyes a pawn that only ${theirs} king guards.`
    return { long: `The ${NAMES[m.piece]} eyes ${pieceOf(theirs, 'p', weak.pawn)}, and only the king guards it.${weak.mate ? ` If ${ours} queen ever lands there, it’s mate.` : ''}`, short: `${eyes}${tail(['Nice!'], ['Careful!'])}` }
  }
  const trade = NOTHING.test(idea) ? offersTrade(fenBefore, uci) : null
  if (trade)
    return {
      long: `${who} ${verb('bring')} the knight to ${m.to}, where it hits ${theirs} ${trade.at} bishop. It’s an offer to trade the knight for it.`,
      short: `${upper(ours)} knight wants to trade itself for ${theirs} bishop.${tail(['Fair swap!'], [''])}`,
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
  const room = NOTHING.test(idea) ? roomForRook(fenBefore, uci) : null
  if (room)
    return {
      long: `${upper(ours)} queen steps off the back rank, so the rook on ${room.rook} can come to ${room.to} and use the ${room.open ? 'open' : 'half-open'} file.`,
      short: `${upper(ours)} queen steps aside to make room for the rook.${tail(['Teamwork!'], [''])}`,
    }
  return NOTHING.test(idea) ? pawnPlan(input, v, tail) : null
}

/** "The pawn makes room for a bishop on b2. From there it would aim at your e5 pawn." */
const diagonalWords = (d: { bishop: Square; target: PieceSymbol; at: Square }, input: ExplainInput, v: Voice) =>
  `The pawn on ${input.uci.slice(2, 4)} makes room for ${sides(v).ours} bishop on ${d.bishop}. From there it would aim at ${pieceOf(sides(v).theirs, d.target, d.at)}.`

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
  // A winning shot gone: the rows tell the shot, and this tells what their own move ran into.
  const hit = facts.shot && !facts.mate ? pawnHitsBack(input.fenBefore, input.uci, input.reply.pv[0]) : null
  if (hit) return hitBackWords(hit, v)
  const story = facts.mates || facts.mate || facts.shot ? null : wentWrong(input, v)
  if (story) return story.long
  const plan = facts.mates || facts.mate || facts.shot ? null : longDiagonal(input.fenBefore, input.uci)
  if (plan) return diagonalWords(plan, input, v)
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
  return { ...told, rows: first?.key === 'idea' && STOPS.test(raw.coach?.idea ?? '') ? [first, { ...row, key: 'why', label: 'Also', shapes: [], play: undefined }, ...rest] : first?.key === 'idea' ? [{ ...first, text: why }, ...rest] : [...told.rows, { ...row, key: 'why', label: !WRONG.includes(input.cls) ? 'Why it works' : raw.coach?.shot || wentWrong(input, voiceOf(input, you)) ? 'Why' : longDiagonal(input.fenBefore, input.uci) ? 'The idea' : 'Why it works', shapes: [], play: undefined }] }
}

/** The coach's face for a moment. */
export type RookMood = 'neutral' | 'pleased' | 'proud' | 'ouch' | 'shocked' | 'thinking'

/**
 * How the coach reacts to a move, as the player's coach: proud of their brilliant or clutch move,
 * pleased with a good one, wincing at their mistake, thinking over a chance they missed, and wide-eyed
 * when the opponent blunders (or finds something brilliant). The opponent's ordinary moves get no face.
 * Watching a game (`mine` null), it's on no one's side: wide-eyed at the big moments, nothing else.
 */
export function coachMood(cls: Cls, mine: boolean | null, mates = false): RookMood {
  if (mine === null) return mates || ['legendary', 'brilliant', 'great', 'mistake', 'blunder', 'miss'].includes(cls) ? 'shocked' : 'neutral'
  if (mates) return mine ? 'proud' : 'ouch'
  if (mine) {
    if (SACRIFICES.has(cls) || cls === 'great') return 'proud'
    if (cls === 'mistake' || cls === 'blunder') return 'ouch'
    if (cls === 'inaccuracy' || cls === 'miss') return 'thinking'
    return cls === 'forced' ? 'neutral' : 'pleased'
  }
  if (cls === 'blunder' || cls === 'mistake' || cls === 'miss' || SACRIFICES.has(cls) || cls === 'great') return 'shocked'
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
  /** The player's own brilliant move (watching, either side's), in SAN. */
  gem?: { san: string; cls: MoveClass },
): { line: string; mood: RookMood } {
  const told = gameLine(result, termination, you)
  return { line: gem ? `${told.line} And ${gem.san} was ${gem.cls}!` : told.line, mood: told.mood }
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
