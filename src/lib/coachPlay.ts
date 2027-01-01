// Coach: a game against Cassie where she checks each of your moves by the review's own rules and, when one goes wrong,
// holds her reply, says what's wrong and lets you take it back. Here: what she stops you for, the verdict on a move
// as it's played, and what she says, as your opponent ("my knight", "your queen").
//
// While the game is on she never gives the next move away: a stop says what your move lets her do (or what kind of
// chance was there), not what you should have played, and praise says what your move did, not what it leads to.
// Only Hint names a move, and only at its last step.
import { Chess, type PieceSymbol, type Square } from 'chess.js'
import { classifyGame, SACRIFICES, type MoveClass, type MoveReview, type ReviewedPosition } from './classify'
import { winPercent, type Color } from './evaluation'
import { lineWins, nullMoveFen, stakes, type EngineLine } from './explain'
import { boardIdeas, loosePieces } from './ideas'
import { uciToMove, type MoveNode } from './tree'

/** How much she helps. She always plays her best: a mode only changes the help. */
export type CoachMode = 'easy' | 'medium' | 'hard' | 'hardcore'

/** Each mode, as named on its tab and as she says it at the start. */
export const COACH_MODES: { value: CoachMode; label: string; says: string }[] = [
  { value: 'easy', label: 'Easy', says: 'I’ll stop you for every slip, before I take anything. Hints are free.' },
  { value: 'medium', label: 'Medium', says: 'I’ll stop you for mistakes and blunders. Small slips just get a word.' },
  { value: 'hard', label: 'Hard', says: 'I’ll only stop you for blunders. No hints.' },
  { value: 'hardcore', label: 'Hardcore', says: 'No stops, no hints, no take backs, no eval bar. We talk after the game.' },
]

/** What each mode stops you for. A Miss counts with the mistakes. */
const STOPPED: Record<CoachMode, readonly MoveClass[]> = {
  easy: ['blunder', 'mistake', 'miss', 'inaccuracy'],
  medium: ['blunder', 'mistake', 'miss'],
  hard: ['blunder'],
  hardcore: [],
}

export const stopsFor = (mode: CoachMode, cls: MoveClass) => STOPPED[mode].includes(cls)
/** Hints: Easy and Medium. */
export const hintsIn = (mode: CoachMode) => mode === 'easy' || mode === 'medium'
/** She talks during the game, and the eval bar shows: all but Hardcore. */
export const talksIn = (mode: CoachMode) => mode !== 'hardcore'

/** Games from before the modes kept what she stopped you for: the mode that stops for the same. */
const FROM_STOP: Record<string, CoachMode> = { slips: 'easy', mistakes: 'medium', blunders: 'hard' }
export const modeOf = (coach: { mode?: CoachMode; stop?: string }): CoachMode => coach.mode ?? FROM_STOP[coach.stop ?? ''] ?? 'medium'

export interface CoachSetup {
  mode: CoachMode
  color: 'white' | 'black'
}

const SETUP_KEY = 'rookahead.coachSetup.v1'
export const DEFAULT_COACH_SETUP: CoachSetup = { mode: 'medium', color: 'white' }
const defaultStorage = (): Storage | undefined => (typeof localStorage === 'undefined' ? undefined : localStorage)

export function loadCoachSetup(storage = defaultStorage()): CoachSetup {
  try {
    const s = JSON.parse(storage?.getItem(SETUP_KEY) ?? 'null') as { mode?: CoachMode; stop?: string; color?: string } | null
    if (!s) return DEFAULT_COACH_SETUP
    const mode = modeOf(s)
    return { mode: COACH_MODES.some((m) => m.value === mode) ? mode : DEFAULT_COACH_SETUP.mode, color: s.color === 'black' ? 'black' : 'white' }
  } catch {
    return DEFAULT_COACH_SETUP
  }
}

export function saveCoachSetup(setup: CoachSetup, storage = defaultStorage()) {
  try {
    storage?.setItem(SETUP_KEY, JSON.stringify(setup))
  } catch {
    // Storage unavailable: not remembered.
  }
}

/** How many positions back a verdict looks: the move's two, and the two before it (a Miss needs the move before). */
export const VERDICT_POSITIONS = 4

/**
 * The review's verdict on the last move of `line` (from the game's start), once its positions have been searched.
 * Only the last few are needed, so a game a reload came back to isn't searched again from its first move. Theory
 * lasts as long as every position since the start was in the book, as in the review.
 */
export function judgeMove(line: MoveNode[], evals: Record<string, ReviewedPosition>, isBook: (fen: string) => boolean): MoveReview | undefined {
  const theory = new Set<string>()
  for (const node of line.slice(1)) {
    if (!isBook(node.fen)) break
    theory.add(node.fen)
  }
  const last = line[line.length - 1]
  return classifyGame(line.slice(-VERDICT_POSITIONS), evals, (fen) => theory.has(fen)).moves[last.id]
}

/** A move of yours with the review's lines round it: what the words are made of. */
export interface CoachInput {
  fenBefore: string
  uci: string
  cls: MoveClass
  best: EngineLine
  reply: EngineLine
}

export interface CoachWords {
  title: string
  words: string
  /** What she can play, when the words are about it: an arrow. */
  threat?: [Square, Square]
  /** What that threatens after it, ringed. */
  ring?: Square
  /** It's only where it leaves the game: look for what her reply threatens, and ask again. */
  vague?: boolean
}

const NAMES: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const turnOf = (fen: string): Color => (fen.split(' ')[1] === 'b' ? 'black' : 'white')
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** "the knight on d5" → "your knight", "the undefended e5 pawn" → "your undefended e5 pawn". */
const named = (what: string, whose: string) => what.replace(/^the /, `${whose} `).replace(/ on [a-h][1-8]$/, '')

/** Forked or won pieces: "your queen and rook", or "both your rooks". */
function pair(what: string, whose: string): string {
  const parts = what.split(' and ').map((x) => named(x, whose))
  if (parts.length !== 2) return named(what, whose)
  return parts[0] === parts[1] ? `both ${parts[0]}s` : `${parts[0]} and ${parts[1].replace(`${whose} `, '')}`
}

/** The ideas worth saying in a game: what a move does to the other side's pieces, strongest first. */
const TACTIC = /^(Forks|Skewers|Pins|Uncovers|Opens|Attacks|Kicks) /

/**
 * What a move does, with its verb as `say` puts it ("fork", "forked"). `mine` and `theirs` are whose the mover's
 * pieces are and whose the other side's are, as Cassie would say them.
 */
function effect(idea: string, say: (verb: string) => string, mine: string, theirs: string): string | null {
  const text = idea.replace(/\.$/, '')
  let m = text.match(/^Forks (.+?): /)
  if (m) return `${say('fork')} ${pair(m[1], theirs)}`
  m = text.match(/^Skewers (.+?): when it moves, (.+) behind it falls$/)
  if (m) return `${say('skewer')} ${named(m[1], theirs)} and ${named(m[2], theirs).replace(`${theirs} `, '')}`
  m = text.match(/^Pins (.+) to (the .+)$/)
  if (m) return `${say('pin')} ${named(m[1], theirs)} to ${named(m[2], theirs)}`
  m = text.match(/^Uncovers check from (.+)$/)
  if (m) return `${say('uncover')} a check from ${named(m[1], mine)}`
  m = text.match(/^Opens (.+) onto (.+)$/)
  if (m) return `${say('uncover')} ${named(m[1], mine)}’s attack on ${named(m[2], theirs)}`
  m = text.match(/^(?:Attacks|Kicks) (.+)$/)
  if (m) return `${say('attack')} ${named(m[1], theirs)}`
  return null
}

const plainVerb = (verb: string) => verb
const present = (verb: string) => `${verb}s`
const past = (verb: string) => ({ fork: 'forked', skewer: 'skewered', pin: 'pinned', uncover: 'uncovered', attack: 'attacked' })[verb] ?? verb

/** A move as something she can do: "My knight can go to f6", "My pawn can take your queen on d5". */
function canPlay(fen: string, uci: string): { text: string; mate: boolean; takes?: Square } | null {
  const chess = new Chess(fen)
  try {
    const m = chess.move(uciToMove(uci))
    const mate = chess.isCheckmate()
    const check = chess.inCheck() && !mate ? ' with check' : ''
    if (m.isKingsideCastle() || m.isQueensideCastle()) return { text: `I can castle${check}`, mate }
    const who = `My ${NAMES[m.piece]} can`
    const takes = m.captured ? (m.isEnPassant() ? 'take your pawn' : m.captured === 'p' ? `take your ${m.to} pawn` : `take your ${NAMES[m.captured]} on ${m.to}`) : null
    const queens = m.promotion ? `become a ${NAMES[m.promotion]}` : null
    const does = takes && queens ? `${takes} and ${queens}` : (takes ?? (queens ? `${queens} on ${m.to}` : `go to ${m.to}`))
    return { text: `${who} ${does}${check}`, mate, takes: m.captured ? m.to : undefined }
  } catch {
    return null
  }
}

/** A mix of pieces is told by what it's worth ("a rook"), which isn't what's won: that's material. */
const worth = (what: string) => (/^a (queen|rook)$/.test(what) ? 'a lot of material' : /^(a piece|a pawn|two pawns)$/.test(what) ? 'some material' : null)

/** What she wins, as hers to say: "wins the knight on d5" → "your knight". */
function prize(wins: string): string {
  const what = wins.replace(/^wins /, '')
  const swap = what.match(/^(the \w+) for (a \w+)$/)
  if (swap) return `${named(swap[1], 'your')} for ${swap[2]}`
  return worth(what) ?? (what === 'the exchange' ? what : pair(what, 'your'))
}

/** What there was to win, without saying where: "wins the knight on d5" → "a knight". */
function chance(wins: string): string {
  const what = wins.replace(/^wins /, '')
  if (what === 'the exchange') return what
  const one = what.match(/^the (?:(\w+) on [a-h][1-8]|[a-h][1-8] pawn)$/)
  if (one) return `a ${one[1] ?? 'pawn'}`
  const swap = what.match(/^the (\w+) for (a \w+)$/)
  return swap ? `a ${swap[1]} for ${swap[2]}` : (worth(what) ?? 'some material')
}

/** Knights and bishops trade evenly. */
const WORTH: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }

/** What her best reply does to you, in a sentence. Null when there's nothing plain to say about it. */
function threatWords({ fenBefore, uci, reply }: CoachInput, loses: string | undefined): string | null {
  const chess = new Chess(fenBefore)
  const yours = chess.move(uciToMove(uci))
  const fen = chess.fen()
  const next = reply.pv[0]
  const move = next && canPlay(fen, next)
  if (!move) return null
  if (move.mate) return `${move.text}, and that’s checkmate.`
  if (reply.score.type === 'mate' && reply.score.value * (turnOf(fen) === 'white' ? 1 : -1) > 0) return `${move.text}, and it’s mate in ${Math.abs(reply.score.value)}.`
  const idea = boardIdeas(fen, next, reply.pv.slice(1)).find((i) => TACTIC.test(i.text))
  const does = idea && effect(idea.text, plainVerb, 'my', 'your')
  // Taking back what you took for as much: whatever she wins comes later, so it isn't that.
  if (move.takes === yours.to && yours.captured && WORTH[yours.captured] >= WORTH[yours.piece]) return null
  const won = loses && prize(loses)
  // "My pawn can take your d5 pawn": nothing to add when that's what she wins, for nothing or for less.
  const same = move.takes && (loses?.includes(move.takes) || won?.startsWith(`your ${NAMES[chess.get(move.takes)?.type ?? 'p']}`))
  if (does && !move.takes) {
    if (/^(fork|skewer)/.test(does) || !won) return `${move.text} and ${does}.`
    return does.endsWith(won) ? `${move.text} and win ${won}.` : `${move.text} and ${does}, and I win ${won}.`
  }
  if (won) return same ? `${move.text}.` : `${move.text}, and I win ${won}.`
  return null
}

/** Tactics worth looking for. Opening a line is in every other move, so it isn't one. */
const KINDS: Record<string, string> = { Forks: 'a fork', Skewers: 'a skewer', Pins: 'a pin', Uncovers: 'a discovered check' }

/** What she's threatening, with the squares to show it: an arrow from each piece, and a ring on what they're after. */
export interface CoachThreat {
  words: string
  arrows: [Square, Square][]
  target?: Square
}

/** "my knight and bishop both aim at your f7 pawn", from the pieces that could take it. */
function aim(fen: string, target: Square): { text: string; from: Square[] } | null {
  const chess = new Chess(fen)
  const what = chess.get(target)
  const takers = chess.moves({ verbose: true }).filter((m) => m.to === target && m.captured && (!m.promotion || m.promotion === 'q'))
  // The king only counts when it's the one doing it.
  const from = takers.filter((m) => m.piece !== 'k' || takers.length === 1)
  if (!what || !from.length) return null
  const yours = what.type === 'p' ? `your ${target} pawn` : `your ${NAMES[what.type]}`
  const order = 'qrbnpk'
  const names = [...from].sort((a, b) => order.indexOf(b.piece) - order.indexOf(a.piece)).map((m) => NAMES[m.piece])
  const squares = from.map((m) => m.from)
  if (names.length === 1) return { text: `my ${names[0]} is attacking ${yours}`, from: squares }
  if (names.length === 2) return { text: names[0] === names[1] ? `both my ${names[0]}s aim at ${yours}` : `my ${names[0]} and ${names[1]} both aim at ${yours}`, from: squares }
  return { text: `${names.length === 3 ? 'three' : 'four or more'} of my pieces aim at ${yours}`, from: squares }
}

/** The position after a move of hers with the move handed back to her: what she'd play next is what she threatens. Null in check. */
export function threatFen(fen: string, uci: string): string | null {
  const chess = new Chess(fen)
  try {
    chess.move(uciToMove(uci))
  } catch {
    return null
  }
  return chess.isGameOver() ? null : nullMoveFen(chess.fen())
}

/** What she'd do next if you passed (`fen`: her to move, `line`: her best), when it mates or wins something. */
export function coachThreat(fen: string, line: EngineLine): CoachThreat | null {
  const uci = line.pv[0]
  const move = uci && canPlay(fen, uci)
  if (!move) return null
  const arrow: [Square, Square] = [uci.slice(0, 2) as Square, uci.slice(2, 4) as Square]
  const mate = line.score.type === 'mate' ? line.score.value * (turnOf(fen) === 'white' ? 1 : -1) : 0
  const next = `Next, ${move.text.replace(/^My/, 'my')}`
  const aimed = move.takes ? aim(fen, move.takes) : null
  if (mate > 0) {
    const end = move.mate ? 'checkmate' : `mate in ${mate}`
    if (aimed && aimed.from.length > 1) return { words: `${capital(aimed.text)}. I’m threatening ${end}.`, arrows: aimed.from.map((s) => [s, move.takes!]), target: move.takes }
    return { words: `${next}, and that’s ${end}.`, arrows: [arrow], target: move.takes }
  }
  const wins = lineWins(fen, line.pv)
  if (!wins) return null
  if (aimed) return { words: `${capital(aimed.text)}.`, arrows: aimed.from.map((s) => [s, move.takes!]), target: move.takes }
  const idea = boardIdeas(fen, uci, line.pv.slice(1)).find((i) => /^(Forks|Skewers) /.test(i.text))
  const does = idea && effect(idea.text, plainVerb, 'my', 'your')
  return { words: does ? `${next} and ${does}.` : `${next}, and I win ${prize(wins)}.`, arrows: [arrow] }
}

/**
 * Why?: what her move (`uci`, played in `fen`) does. A fork or a skewer is on the board already; otherwise it's what
 * she threatens next (`threat`, from the position with the move handed back to her), or what she's just won
 * (`loses`, her first reply only). Null when it's none of them.
 */
export function whyWords(fen: string, uci: string, pv: string[], threat: CoachThreat | null, loses?: string): CoachThreat | null {
  const ideas = boardIdeas(fen, uci, pv)
  const told = (kinds: RegExp): CoachThreat | null => {
    const idea = ideas.find((i) => kinds.test(i.text))
    const does = idea && effect(idea.text, present, 'my', 'your')
    const piece = new Chess(fen).get(uci.slice(0, 2) as Square)
    if (!idea || !does || !piece) return null
    const arrows = idea.shapes.flatMap((s): [Square, Square][] => (s.dest ? [[s.orig as Square, s.dest as Square]] : []))
    // A pin can be another piece's, along a line the move opened.
    const by = arrows[0] && arrows[0][0] !== uci.slice(2, 4) ? new Chess(fen).get(arrows[0][0])?.type : piece.type
    return { words: `My ${NAMES[by ?? piece.type]} ${does}.`, arrows }
  }
  const took = new Chess(fen).moves({ verbose: true }).some((m) => m.lan === uci && m.captured)
  return told(/^(Forks|Skewers) /) ?? threat ?? told(/^Pins /) ?? (took && loses ? { words: `That wins ${prize(loses)}.`, arrows: [] } : null)
}

/** The kind of chance the best move was, without saying which move it is. */
function missedIdea({ fenBefore, best }: CoachInput): string | null {
  const idea = best.pv[0] && boardIdeas(fenBefore, best.pv[0], best.pv.slice(1)).find((i) => TACTIC.test(i.text) && i.weight >= 18)
  const kind = idea && idea.text.split(' ')[0]
  return KINDS[kind || ''] ?? null
}

/** Where it leaves the game, when there's no plain reason to give. */
function shift({ fenBefore, best, reply }: CoachInput): string {
  const win = (line: EngineLine) => (turnOf(fenBefore) === 'white' ? winPercent(line.score) : 100 - winPercent(line.score))
  const [before, after] = [win(best), win(reply)]
  if (before >= 75 && after < 75) return after >= 55 ? 'You were winning. Now it’s much closer.' : after > 45 ? 'You were winning. This lets me back in.' : 'You were winning. Now I’m better.'
  if (before >= 55 && after < 55) return after > 45 ? 'You were better. This evens things up.' : 'You were better. Now I am.'
  if (after <= 25) return before <= 25 ? 'This makes it even harder for you.' : 'This gives me a winning game.'
  if (after <= 45 && before > 45) return 'This gives me the better game.'
  return after >= 55 ? 'You’re still better, but not by as much.' : 'This makes your game harder.'
}

const TITLES: Partial<Record<MoveClass, string>> = {
  blunder: 'Careful!',
  mistake: 'Not so good.',
  miss: 'You missed something.',
  inaccuracy: 'Small slip.',
  great: 'The only move!',
  legendary: 'What a shot!',
  brilliant: 'What a shot!',
}

/**
 * What she says about your move: what's wrong with one she stops you for (or mentions), or what a special one did.
 * Null for every other move: she stays quiet. `next` is what her reply threatens: it's the reason when the reply wins
 * nothing by itself. Until it's known, `vague` says it's worth looking for.
 */
export function coachWords(input: CoachInput, next?: CoachThreat | null): CoachWords | null {
  const title = TITLES[input.cls]
  if (!title) return null
  if (input.cls === 'great' || SACRIFICES.has(input.cls)) return { title, words: praise(input) }
  const { loses, wins } = stakes(input)
  const mover = turnOf(input.fenBefore) === 'white' ? 1 : -1
  const mateFor = (line: EngineLine) => (line.score.type === 'mate' ? line.score.value * mover : 0)
  const threat = (): CoachWords | null => {
    const words = threatWords(input, loses)
    const next = input.reply.pv[0]
    return words ? { title, words, threat: [next.slice(0, 2) as Square, next.slice(2, 4) as Square] } : null
  }
  // She mates, or wins something: that's what's wrong with it.
  if (mateFor(input.reply) < 0 || loses) {
    const said = threat()
    if (said) return said
  }
  if (mateFor(input.best) > 0 && mateFor(input.reply) <= 0) return { title: 'You had mate!', words: mateFor(input.best) === 1 ? 'It was checkmate in one. Look at every check.' : `There was a mate in ${mateFor(input.best)}. Look at your checks first.` }
  if (wins) return { title, words: `You could have won ${chance(wins)}. ${shift(input)}` }
  const missed = missedIdea(input)
  // A Miss is about the chance itself.
  if (missed && input.cls === 'miss') return { title, words: `There was ${missed} here. ${shift(input)}` }
  // "My bishop can take your bishop on c4. Then my knight and bishop both aim at your f7 pawn."
  const reply = input.reply.pv[0]
  const played = new Chess(input.fenBefore)
  played.move(uciToMove(input.uci))
  const move = reply ? canPlay(played.fen(), reply) : null
  // Only when the piece she replies with is part of it: anything else was there before your move.
  if (next && move && next.arrows.some(([from]) => from === reply.slice(2, 4))) {
    const then = next.words.replace(/^Next, /, '')
    const attack = then.match(/^My \w+ is attacking (.+)$/)
    const words = attack ? (move.takes ? `${move.text}. Then it attacks ${attack[1]}` : `${move.text} and attack ${attack[1]}`) : `${move.text}. Then ${/^I[ ’]/.test(then) ? then : then.charAt(0).toLowerCase() + then.slice(1)}`
    return { title, words, threat: [reply.slice(0, 2) as Square, reply.slice(2, 4) as Square], ring: next.target }
  }
  const vague = next === undefined && Boolean(reply)
  if (missed) return { title, words: `There was ${missed} here. ${shift(input)}`, vague }
  const said = threat() ?? answer(input, title)
  return said ? { ...said, words: `${said.words} ${shift(input)}`, vague } : { title, words: shift(input), vague }
}

/** Her best reply on its own, when nothing plain comes of it. Not a capture: that would be a trade, which isn't the reason. */
function answer({ fenBefore, uci, reply }: CoachInput, title: string): CoachWords | null {
  const next = reply.pv[0]
  const chess = new Chess(fenBefore)
  chess.move(uciToMove(uci))
  const move = next ? canPlay(chess.fen(), next) : null
  return move && !move.takes ? { title, words: `${move.text}.`, threat: [next.slice(0, 2) as Square, next.slice(2, 4) as Square] } : null
}

const FOUND = ['Nothing else was as good.', 'And you found it.', 'Well spotted.']

/** What a special move did. Never what comes next: that's still yours to find. */
function praise({ fenBefore, uci, cls, reply }: CoachInput): string {
  const chess = new Chess(fenBefore)
  const move = chess.move(uciToMove(uci))
  if (chess.isCheckmate()) return 'That’s checkmate. Well played!'
  if (SACRIFICES.has(cls)) return 'That’s a sacrifice, and it works.'
  const idea = boardIdeas(fenBefore, uci, reply.pv).find((i) => TACTIC.test(i.text))
  const did = idea && effect(idea.text, past, 'your', 'my')
  // What it won't say: that it hit a pawn, or opened a line. Neither makes a move the only one.
  if (did && !/^Opens|pawn/.test(idea.text)) return `You ${did}.`
  // Its piece was about to fall, and now it isn't.
  const mine = move.color
  if (loosePieces(fenBefore, mine).includes(move.from) && !loosePieces(chess.fen(), mine).includes(move.to) && move.piece !== 'p') return `You saved your ${NAMES[move.piece]}.`
  return FOUND[Number(fenBefore.split(' ')[5]) % FOUND.length]
}

/** A hint's three steps: the idea, the piece (ringed), then the move (an arrow). */
export interface CoachHint {
  title: string
  words: string
  ring?: Square
  arrow?: [Square, Square]
}

/** What Hint's button says before each step, so you know what you're asking for. */
export const HINT_LABELS = ['Hint', 'Which piece?', 'Show the move']

/** The hint at `step` (1 to 3), from the engine's best line in the position. */
export function coachHint(fen: string, best: EngineLine, step: number): CoachHint | null {
  const uci = best.pv[0]
  if (!uci) return null
  const chess = new Chess(fen)
  let move
  try {
    move = chess.move(uciToMove(uci))
  } catch {
    return null
  }
  const [from, to] = [move.from, move.to]
  if (step === 2) return { title: move.piece === 'k' ? 'Use your king.' : `Use your ${NAMES[move.piece]}.`, words: move.piece === 'k' ? 'It’s the piece to move.' : `The one on ${from}.`, ring: from }
  const idea = boardIdeas(fen, uci, best.pv.slice(1)).find((i) => TACTIC.test(i.text))
  if (step >= 3) {
    const castles = move.isKingsideCastle() || move.isQueensideCastle()
    const does = chess.isCheckmate() ? 'be checkmate' : idea && effect(idea.text, plainVerb, 'your', 'my')
    const title = castles ? 'Castle.' : `${capital(NAMES[move.piece])} ${move.captured ? 'takes on' : 'to'} ${to}.`
    const words = does === 'be checkmate' ? 'That’s checkmate.' : does ? `It would ${does}.` : 'That’s the best move here.'
    return { title, words, arrow: [from, to] }
  }
  return { title: 'Here’s a clue.', words: clue(fen, best, move.color, idea?.text) }
}

function clue(fen: string, best: EngineLine, me: 'w' | 'b', idea: string | undefined): string {
  const uci = best.pv[0]
  const chess = new Chess(fen)
  if (chess.inCheck()) return 'You’re in check. How can you get out of it?'
  const sign = me === 'w' ? 1 : -1
  if (best.score.type === 'mate' && best.score.value * sign > 0) return best.score.value * sign === 1 ? 'You have checkmate in one.' : `You have a mate in ${best.score.value * sign}.`
  const kind = KINDS[idea?.split(' ')[0] ?? '']
  if (kind) return `There’s ${kind} here.`
  const move = chess.move(uciToMove(uci))
  // Something of yours is in danger, and the best move sees to it.
  const before = loosePieces(fen, me)
  const after = loosePieces(chess.fen(), me)
  const safe = before.find((s) => (s === move.from ? !after.includes(move.to) : !after.includes(s)))
  const piece = safe && new Chess(fen).get(safe)
  if (piece) return `Your ${piece.type === 'p' ? `${safe} pawn` : `${NAMES[piece.type]} on ${safe}`} is in danger.`
  if (move.captured) return 'There’s something worth taking.'
  if (move.isKingsideCastle() || move.isQueensideCastle()) return 'Think about your king’s safety.'
  const home = me === 'w' ? '1' : '8'
  if ((move.piece === 'n' || move.piece === 'b') && move.from[1] === home) return 'One of your pieces hasn’t joined the game yet.'
  if (move.piece === 'p') return 'Look at your pawn moves.'
  return 'One of your pieces has a better square.'
}

/** A word on a move with nothing special about it, a few of each so she doesn't repeat herself. */
const NODS: Partial<Record<MoveClass, string[]>> = {
  book: ['Book move.', 'That’s theory.', 'A main line.'],
  best: ['Best move.', 'Spot on.', 'Exactly.', 'That’s the one.'],
  excellent: ['Good move.', 'Nice.', 'Well played.', 'Solid.'],
  good: ['Fine.', 'That works.', 'Reasonable.'],
}

/** Her word on your move when it's neither special nor wrong: the opening when one starts, or a nod. */
export function nodWords(cls: MoveClass | undefined, ply: number, opening?: string): string | undefined {
  if (opening) return `The ${opening}.`
  const nods = cls && NODS[cls]
  return nods ? nods[Math.floor(ply / 2) % nods.length] : undefined
}

const PIECE_OUT: Partial<Record<PieceSymbol, string>> = { n: 'My knight comes out.', b: 'My bishop joins the game.' }

/**
 * What her own move does, in words, once it's on the board. `pv`: her line from it (the review's), for what it
 * threatens. In Hard she says only what anyone can see: a capture, a check, castling. Never a bare move.
 */
export function herMoveWords(fen: string, uci: string, pv: string[], mode: CoachMode): string {
  const chess = new Chess(fen)
  let m
  try {
    m = chess.move(uciToMove(uci))
  } catch {
    return 'Your move.'
  }
  if (chess.isCheckmate()) return 'That’s checkmate, sorry!'
  const check = chess.inCheck()
  if (m.isKingsideCastle() || m.isQueensideCastle()) return check ? 'I castle, with check.' : 'I’ll castle, to keep my king safe.'
  if (m.promotion) return `My pawn becomes a ${NAMES[m.promotion]}${check ? ', with check' : ''}.`
  if (m.captured) {
    const what = m.isEnPassant() ? 'your pawn' : m.captured === 'p' ? `your ${m.to} pawn` : `your ${NAMES[m.captured]}`
    return `I take ${what}${check ? ', with check' : ''}.`
  }
  if (check) return `Check, from my ${NAMES[m.piece]}.`
  if (mode === 'easy' || mode === 'medium') {
    const idea = boardIdeas(fen, uci, pv).find((i) => /^(Forks|Skewers|Pins|Attacks|Kicks) /.test(i.text))
    const does = idea && effect(idea.text, present, 'my', 'your')
    if (does && !/pawn$/.test(does)) return `My ${NAMES[m.piece]} ${does}.`
  }
  const home = m.color === 'w' ? '1' : '8'
  if (PIECE_OUT[m.piece] && m.from[1] === home) return PIECE_OUT[m.piece]!
  if (m.piece === 'p') return `I push my pawn to ${m.to}.`
  return `My ${NAMES[m.piece]} goes to ${m.to}.`
}
