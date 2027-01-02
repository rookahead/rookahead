// What Cassie says beside a puzzle (Rated and its themes): short, a little cheeky, and nothing about what the puzzle is
// until it's over. Then the idea, with a joke after a clean solve and without one after a miss. Never a move's name.
// (The daily puzzle has its own words: lib/dailyStories.ts.)
import { ideaOf, type PieceType, type Puzzle } from './puzzles'

const NAMES: Record<PieceType, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

const ASK = ['Your move.', 'Something’s here. Go find it.', 'Look twice. Then move.']
const WAIT = 'Take your time. I’ll wait.'
/** How long you look at a puzzle before she says so, in seconds. */
export const WAIT_AFTER = 30
const RIGHT = ['Good. Not done yet.', 'Yes. Keep at it.']
const AGAIN = ['Oh, you see it!!', 'You’re not guessing, are you?']
const WRONG = ['Nope.', 'Nice try. No.']
const MATES = ['Checkmate. Their king had other plans.', 'Checkmate. Nowhere left to run.', 'Checkmate. That’s that.', 'Checkmate. You can stop the clock.']
const PLAIN = ['Not obvious. You saw it anyway.', 'That was the one. Sharp eyes!!', 'Found it. I was about to help.']

const FORKS: Record<PieceType, string> = { p: 'A pawn!!', n: 'Classic knight.', b: 'Sneaky!!', r: 'Rude!!', q: 'Greedy. I like it.', k: 'The king!!' }

const at = (ways: string[], n: number) => ways[n % ways.length]

let turn = Math.floor(Math.random() * 12)
let of = ''
/** A puzzle's place in the round: each new one is next, so she doesn't say the same thing twice running. */
export function turnOf(id: string): number {
  if (id !== of) {
    of = id
    turn++
  }
  return turn
}

/** While it's yours to find. `waited`: you've looked at it a good while without a move. */
export const askLine = (n: number, waited = false) => (waited ? WAIT : at(ASK, n))

/** Hint: the piece, and no more. */
export const hintLine = (piece: PieceType) => `It’s this ${NAMES[piece]}. The rest is on you.`

/** A right move, with more to come: `found` is how many so far, `clean` with no miss or hint. */
export const rightLine = (n: number, found: number, clean: boolean) => at(clean && found > 1 ? AGAIN : RIGHT, n + found)

/** A wrong one: `slips` so far on this puzzle. */
export const wrongLine = (slips: number) => at(WRONG, Math.max(0, slips - 1))

/** By theme: the idea and its joke, then the idea alone as it's told after a miss. `x`: the piece it won, when that's plain. */
const IDEAS: Record<string, (x: string | null) => [solved: string, missed: string]> = {
  smotheredMate: () => ['Smothered by their own pieces. Ouch!!', 'Their own pieces smother the king.'],
  backRankMate: () => ['Back-rank mate. That king needed some air.', 'A back-rank mate. That king had no air.'],
  pin: (x) => (x ? [`The pin won the ${x}. Cruel. I like it.`, `The pin wins the ${x}.`] : ['The pin did the work. Cruel. I like it.', 'The pin does the work.']),
  skewer: (x) => [`A skewer, and the ${x ?? 'piece'} behind fell. Ouch!!`, `A skewer, and the ${x ?? 'piece'} behind falls.`],
  discoveredAttack: (x) => (x ? [`A discovered attack won the ${x}. Sneaky!!`, `A discovered attack wins the ${x}.`] : ['A discovered attack. Sneaky!!', 'A discovered attack.']),
  doubleCheck: () => ['Two checks at once. Rude!!', 'Two checks at once.'],
  deflection: (x) => (x ? [`The defender got pulled away, and the ${x} fell. Oops.`, `The defender gets pulled away, and the ${x} falls.`] : ['The defender got pulled away. Oops.', 'The defender gets pulled away.']),
  attraction: () => ['You lured their piece onto the wrong square. Sly!!', 'Their piece is lured onto the wrong square.'],
  capturingDefender: (x) => (x ? [`You took out the guard, and the ${x} fell. Tidy.`, `The guard goes, and the ${x} falls.`] : ['You took out the guard. Tidy.', 'The guard goes first.']),
  trappedPiece: (x) => [`The ${x ?? 'piece'} had nowhere to go. Poor thing.`, `The ${x ?? 'piece'} has nowhere to go.`],
  hangingPiece: (x) => [`A loose ${x ?? 'piece'}, picked up. Finders keepers!!`, `The ${x ?? 'piece'} was loose.`],
  promotion: () => ['The pawn made it. All grown up!!', 'The pawn makes it to the end.'],
  zugzwang: () => ['Every move they have loses. Awkward.', 'Every move they have loses.'],
  intermezzo: (x) => (x ? [`An in-between move won the ${x}. Patience pays.`, `An in-between move wins the ${x}.`] : ['An in-between move. Patience pays.', 'An in-between move.']),
  quietMove: () => ['A quiet move. No noise, all trouble.', 'A quiet move does it.'],
  sacrifice: () => ['The sacrifice paid off. Brave!!', 'The sacrifice pays off.'],
}

/** Once it's over: what the idea was. `missed`: after a wrong move or a hint. */
export function overLine(p: Puzzle, n: number, missed: boolean): string {
  const told = (idea: string) => `There it was. ${idea}`
  const { theme, mate, fork, forker, won } = ideaOf(p)
  if (fork) {
    const [a, b] = fork.hits.map((h) => NAMES[h])
    const hit = a === b ? `both ${a}s` : `the ${a} and the ${b}`
    return missed ? told(`Your ${NAMES[fork.by]} forks ${hit}.`) : `Your ${NAMES[fork.by]} forked ${hit}. ${FORKS[fork.by]}`
  }
  if (forker) return missed ? told(`A ${NAMES[forker]} fork.`) : `A ${NAMES[forker]} fork. ${FORKS[forker]}`
  const idea = theme && IDEAS[theme]?.(won && NAMES[won])
  if (idea) return missed ? told(idea[1]) : idea[0]
  if (mate) return missed ? told('Checkmate.') : at(MATES, n)
  if (won) return missed ? told(`It wins ${won === 'q' ? 'the' : 'a'} ${NAMES[won]}.`) : `You won ${won === 'q' ? 'the' : 'a'} ${NAMES[won]}. They’ll miss it.`
  return missed ? 'There it was. Now you know.' : at(PLAIN, n)
}
