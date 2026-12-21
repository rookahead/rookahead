// The coach's voice: one short point, then a bit of cheek, the way a friend talks beside the board. The long reasons
// are Explain's. A quip is about the move, never about the player, and there's none when the player is losing.

type Quips = readonly string[]
export interface Take {
  text: string
  quips: Quips
}

/** Who a good move belongs to: the player ('mine'), the player's opponent, or a side in a watched game. */
export type Who = 'mine' | 'theirs' | 'watched'

const NONE: Quips = ['']
const PHEW: Quips = ['Phew!', 'Good catch!', '']
const CALM: Quips = ['Solid from them.', '', 'Fair enough.', '', 'Let’s see what you do.']

/** What a good move does (already in plain words), cut to its point: a pattern, the short way to say it, and the quips for each side. */
const TAKES: [RegExp, string | ((m: RegExpMatchArray, who: Who) => string), Quips, Quips][] = [
  [/^(.+?) starts? a mate in (\d+).*/, (m, who) => (who === 'mine' ? `You have mate in ${m[2]}.` : `${m[1]} ${m[1] === 'They' ? 'have' : 'has'} mate in ${m[2]}.`), ['Finish it!', 'Don’t blink!'], ['Uh oh!']],
  [/^(.+?) threatens? mate .*/, (m, who) => `${m[1]} threaten${who === 'mine' || m[1] === 'They' ? '' : 's'} checkmate.`, ['Subtle!', 'Did they notice?', 'Shh!'], ['Careful!', 'Don’t miss it!']],
  [/^(.+?) stops? mate .*/, (m, who) => `${m[1]} stop${who === 'mine' || m[1] === 'They' ? '' : 's'} the checkmate.`, ['Phew!', 'That was close!'], ['Party pooper!', 'Oh, they noticed.']],
  [/^.*\b[Nn]othing saves the king now.*/, (_, who) => (who === 'theirs' ? 'Nothing saves their king now.' : 'Nothing saves the king now.'), NONE, ['Finish it!']],
  [/^The only legal move$/, 'The only legal move.', ['Easy choice!', 'No need to think!'], ['They had no choice.', '']],

  // Forks: what's about to fall is the point.
  [/^(.+? forks? (?:their|your|White’s|Black’s) two (\w+)s).*/, '$1.', ['One of them is going!'], ['Annoying!']],
  [/^(.+? forks? (?:their|your|White’s|Black’s) king and (\w+)).*/, '$1.', ['Say goodbye to the $2!', 'Ouch!'], ['Ouch!', 'Rude!']],
  [/^(.+? forks? (?:their|your|White’s|Black’s) \w+ and \w+).*/, '$1.', ['They can’t save both!', 'Greedy, I like it!'], ['Annoying!', 'Rude!']],
  [/^(.+? takes? .+? and forks? .+)$/, '$1.', ['Greedy, I like it!'], ['Rude!']],
  [/^(.+? skewers? [^:]+).*/, '$1.', ['Like a kebab!'], ['Ouch!']],
  [/^(.+? pins? [^:]+).*/, '$1.', ['Annoying, isn’t it?', 'Stay there!', ''], ['Annoying!', '', 'Rude!']],
  [/^(.+? traps? [^:]+).*/, '$1.', ['Nowhere to run!'], ['Uh oh!']],

  // Out of check, and what still falls.
  [/^(.+?) gets? out of check, but .+? still wins? (.+)$/, (m, who) => (who === 'mine' ? `You get out of check, but you still lose ${m[2]}.` : `${m[1]} ${m[1] === 'They' ? 'get out of check, but still lose' : 'gets out of check, but still loses'} ${m[2]}.`), ['Not ideal.'], ['Nice!', 'Take it!']],
  [/^(.+? gets? out of check)$/, '$1.', ['Phew!', ''], ['']],

  // Taking things.
  [/^(.+? takes? back (?:the|a) \w+) and .*/, '$1.', ['Fair is fair.', '', 'Of course.'], CALM],
  [/^(.+? takes? back (?:the|a) \w+)$/, '$1.', ['Fair is fair.', '', 'Of course.'], CALM],
  [/^(.+? takes? a pawn), then .+ wins? .+$/, '$1, and there’s more to come.', ['Hungry!'], ['Ouch!']],
  [/^(.+? trades? \w+s, then .+ wins? .+)$/, '$1.', ['Sneaky!', 'All part of the plan!'], ['Sneaky!', '']],
  [/^(.+?) (?:takes? the \w+|trades? [^,]+), then (.+ wins? .+)$/, (m) => `${m[1]} trade${/^(You|They)$/.test(m[1]) ? '' : 's'} first, then ${m[2]}.`, ['Sneaky!', 'All part of the plan!'], ['Sneaky!', '']],
  [/^(.+? trades? (?:\w+s|the \w+ for the \w+))$/, '$1.', ['Fair is fair.', ''], CALM],
  [/^(.+? wins? the \w+ for .+)$/, '$1.', ['Good business!', 'What a deal!'], ['Ouch!']],
  [/^(.+?) wins? the exchange$/, (m, who) => `${m[1]} win${who === 'mine' || m[1] === 'They' ? '' : 's'} a rook for a smaller piece.`, ['Good business!'], ['Ouch!']],
  [/^(.+? wins? .+)$/, '$1.', ['Thank you very much!', 'Yum!', 'Free stuff!'], ['Ouch!', 'Rude!', '']],
  [/^(.+? takes? (?:the|a) \w+) and .*/, '$1.', ['', 'Yum!'], CALM],
  [/^(.+? takes? (?:the|a) \w+)$/, '$1.', ['', 'Yum!'], CALM],

  // Attacking and defending.
  [/^(.+? (?:attacks?|kicks?) (?:their|your|White’s|Black’s)) (?:undefended )?queen$/, '$1 queen.', ['Run, queen, run!', 'She has to move!'], ['Careful!', 'Mind your queen!']],
  [/^(.+? (?:attacks?|kicks?) (?:their|your|White’s|Black’s)) undefended (\w+)$/, '$1 $2.', ['Nobody’s guarding it!', 'Finders keepers!', 'Did they forget it?'], ['Nobody’s guarding it!', 'Careful!']],
  [/^(.+? kicks? .+)$/, '$1.', ['Shoo!', 'Off you go!', ''], ['Rude!', '']],
  [/^(.+? attacks? .+)$/, '$1.', ['Boo!', '', 'Your move, buddy!'], ['Careful!', '']],
  [/^(.+? piles? up on (?:their|your|White’s|Black’s) \w+): (\d) attackers? against (\d).*/, (m) => `${m[1]}.${+m[2] > +m[3] ? ` ${['', 'One', 'Two', 'Three', 'Four', 'Five'][+m[2]]} against ${['none', 'one', 'two', 'three', 'four'][+m[3]]}.` : ''}`, ['Unfair, and I like it!', ''], ['Careful!', '']],
  [/^(.+? protects? (?:their|your|White’s|Black’s)) (?:hanging|threatened) (\w+)$/, '$1 $2.', PHEW, ['', 'Shame.', 'Oh well.']],
  [/^(.+? saves?) (?:the|their|your) attacked (\w+)$/, '$1 the $2.', PHEW, ['', 'Shame.', 'Oh well.']],

  // Getting the pieces out, and where they go.
  [/^(.+? castles?): .*/, '$1.', ['Safe king, happy rook!', 'The king goes to bed early.'], ['Safe and sound.', 'Hiding already?']],
  [/^(.+? castles?)$/, '$1.', ['Safe king, happy rook!'], ['Safe and sound.']],
  [/^(.+? develops? the \w+)$/, '$1.', ['Good morning!', '', 'Wake up, everyone!', ''], ['', 'Let’s see what you do.', '']],
  [/^(.+? takes? the (?:half-)?open file(?:, aiming at .+)??)(?: and .*)?$/, '$1.', ['Rooks love that!', ''], ['', '']],
  [/^(.+? challenges? .+ pawn) to open lines$/, '$1.', ['Pick a fight, why not!', 'Let’s open things up!', ''], ['Here we go!', '']],
  [/^(?:.+?) opens? (their|your|White’s|Black’s) (\w+) onto ((?:their|your|White’s|Black’s) \w+)$/, (m) => `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]} now stares at ${m[3]}.`, ['Awkward!', '', 'Spooky!'], ['Awkward!', '']],
  [/^(.+? opens? a line for .+)$/, '$1.', ['Fresh air!', ''], ['', '']],
  [/^(.+? pushe?s? the passed pawn), close to queening$/, '$1.', ['Almost a queen!', 'Run, little pawn!'], ['Stop that pawn!', 'Careful!']],
  [/^(.+? pushe?s? the passed pawn)$/, '$1.', ['Run, little pawn!'], ['Stop that pawn!']],
  [/^(.+? makes? a passed pawn).*/, '$1.', ['Run, little pawn!'], ['Keep an eye on it!']],
  [/^(.+? promotes? the pawn to a \w+).*/, '$1.', ['All grown up!'], ['Uh oh!']],
  [/^(.+? puts? the \w+ on an outpost).*/, '$1.', ['No pawn can kick it out!'], ['Annoying!']],
  [/^(.+? brings? the \w+ to the centre).*/, '$1.', ['Best seat in the house!', ''], ['', '']],
  [/^(.+? brings? the rook to the seventh rank).*/, '$1.', ['Pawns for dinner!'], ['Careful!']],
  [/^(.+? brings?) (?:White|Black)’s least active piece, (the \w+), into play$/, '$1 the laziest piece, $2, into play.', ['Finally!', 'Good morning!'], ['']],
  [/^(.+? gives? the king a square to escape to).*/, '$1.', ['Smart!', 'Just in case!'], ['', '']],
  [/^(.+? connects? the rooks).*/, '$1.', ['Teamwork!'], ['']],
  [/^(.+? doubles? the \w+).*/, '$1.', ['Double trouble!'], ['Careful!']],
  [/^(.+? gives? check).*/, '$1.', ['Just saying hi!', 'Hello there!'], ['Rude!', '']],
  [/^(.+? uncovers? check).*/, '$1.', ['Surprise!'], ['Ouch!']],
]

const SOLID: Record<'best' | 'other' | 'theirs', Quips> = {
  best: ['The best move here. No fireworks needed.', 'Quiet, but nothing beats it.', 'Nothing flashy. Just the best move.'],
  other: ['Nothing fancy, nothing wrong.', 'A quiet move. That’s fine too.', 'Not exciting, but it works.'],
  theirs: ['Your opponent plays it quiet.', 'A quiet move by your opponent.', 'Nothing fancy from them.'],
}

/** A move with nothing to point at. */
export const quiet = (who: Who, best: boolean): Quips => (who === 'mine' ? SOLID[best ? 'best' : 'other'] : who === 'theirs' ? SOLID.theirs : ['A quiet move.'])

/** The short way to say what a good move does, with its quips: null when it's short as it is. */
export function short(text: string, who: Who): Take {
  for (const [re, to, mine, theirs] of TAKES) {
    const m = text.match(re)
    if (!m) continue
    const said = typeof to === 'string' ? to.replace(/\$(\d)/g, (_, i) => m[+i]) : to(m, who)
    return { text: said, quips: who === 'watched' ? NONE : (who === 'mine' ? mine : theirs).map((q) => q.replace(/\$(\d)/g, (_, i) => m[+i])) }
  }
  return { text: `${text.split(': ')[0].replace(/\.$/, '')}.`, quips: NONE }
}

/** After something goes wrong for the player, or right. */
export const OUCH = {
  blunder: ['Not nice!', 'Not good.', 'Oh dear!', 'Generous!'],
  mistake: ['Not good.', 'Oops!', 'Oh no!'],
  inaccuracy: ['Oops!', 'Hmm.'],
  miss: ['Oh well!', 'Next time!'],
  mate: ['Yikes!', 'Oh no!'],
}
export const GIFT = {
  blunder: ['Say thank you!', 'How kind!', 'Take it!'],
  mistake: ['Take it!', 'Don’t be shy!', ''],
  missed: ['Lucky you!', 'Phew!', 'Don’t tell them!'],
  mate: ['Go get it!', 'Don’t miss it!'],
}
