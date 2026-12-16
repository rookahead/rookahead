// What Cassie says beside the log in and sign up form: something for each step and what went wrong there, for the time
// of day, for where you were headed, and for who's back. Which one it opens on changes from visit to visit, tapping
// her brings the next, and after a while she has a word about that too.
import { greeting } from '../../lib/home'

export type Moment = 'login' | 'signup' | 'wrong' | 'exists' | 'code' | 'badcode' | 'forgot' | 'reset' | 'newpass' | 'name' | 'trouble' | 'away' | 'loading'

export interface Visit {
  hour: number
  /** The page you're going to once you're in. */
  next: string
  /** Your Chess.com or Lichess username, if this browser has it. */
  name?: string
  /** There are a guest's games here. */
  games: boolean
}

const SPAM = 'Can’t see it? Look in spam.'

/** What she says first when you're on your way somewhere: [logging in, signing up]. */
const HEADED: [RegExp, string, string][] = [
  [/^\/bootcamp/, 'Log in and we’ll head to Bootcamp.', 'Bootcamp needs an account. It’s free!'],
  [/^\/(messages|(profile\/)?friends|@)/, 'Log in and find your friends.', 'Sign up to add friends. It’s free!'],
  [/^\/puzzles/, 'Log in, then back to your puzzles.', 'Sign up, then back to your puzzles.'],
  [/^\/play/, 'Log in, then let’s play.', 'Sign up, then let’s play.'],
]

const LINES: Record<Exclude<Moment, 'login' | 'signup'>, string[]> = {
  // These go in order, a line for each time it goes wrong.
  wrong: ['Hmm, that’s not it. Try again?', 'Is Caps Lock on, maybe?', 'Forgot it? I can send you a code.'],
  badcode: ['That code didn’t work. Try once more?', 'Use the code from the newest email.'],
  trouble: ['Hmm, that didn’t work. Try again?', 'Still stuck? Give it a minute.'],
  exists: ['I think we’ve met before!'],
  code: ['Check your email. I sent you a code.', 'Your code is on its way.'],
  forgot: ['It happens! I’ll send you a code.', 'No worries. Let’s get you back in.'],
  reset: ['Check your email for a code.'],
  newpass: ['Pick one you’ll remember.', 'Longer is stronger.'],
  name: ['What should I call you?', 'Now the fun part: your name.', 'Pick a good one. Your rivals will see it.'],
  away: ['See you in a moment.'],
  loading: ['One moment…'],
}
const IN_ORDER: Moment[] = ['wrong', 'badcode', 'trouble']

const turned = (lines: string[], by: number) => lines.map((_, i) => lines[(i + by) % lines.length])

/** Her lines for a moment, the first one first. `seed` (a whole number) picks where a list starts. */
export function linesFor(moment: Moment, { hour, next, name, games }: Visit, seed: number): string[] {
  if (moment !== 'login' && moment !== 'signup') return IN_ORDER.includes(moment) ? LINES[moment] : turned(LINES[moment], seed)
  const headed = HEADED.find(([path]) => path.test(next))
  // A long name would fill the bubble.
  const who = name && name.length <= 15 ? name : null
  const late = hour >= 22 || hour < 5
  if (moment === 'login') {
    const lines = [
      late ? 'Still up? One more game, then.' : `${greeting(hour, who)}! Ready to play?`,
      who ? `Welcome back, ${who}!` : 'Welcome back! Ready for another game?',
      'There you are! Shall we play?',
      'I’ve been practising. Have you?',
      'Back for more? I like that.',
    ]
    return [...(headed ? [headed[1]] : []), ...turned(lines, seed)]
  }
  const lines = [
    'Hi, I’m Cassie. Let’s save your games.',
    'New here? I’ll show you around.',
    'Hi! First an account, then a game?',
    late ? 'Up late? Me too. I’m Cassie.' : `${greeting(hour)}! I’m Cassie.`,
  ]
  return [...(headed ? [headed[2]] : []), ...(games ? ['You’ve got games here. Let’s save them.'] : []), ...turned(lines, seed)]
}

/** What she says once you've been at it a while, and after how long. */
export const LATER: Partial<Record<Moment, [string, number]>> = {
  login: ['Take your time. No clock here.', 40000],
  signup: ['Take your time. No clock here.', 40000],
  code: [SPAM, 25000],
  reset: [SPAM, 25000],
  name: ['Take your time. Names are hard.', 30000],
}
