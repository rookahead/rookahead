import { useEffect, useRef, useState } from 'react'
import type { Color } from '../../lib/evaluation'

// Cassie talking while you play her, in a bubble over the board: a word on her captures and yours, on checks, on a
// takeback or a hint, now and then on a quiet move of hers, and at the end. In her voice for her level: keen and
// sweet while she's young (levels 1 to 3), cheeky in the middle (4 to 6), cool and sure of herself at the top (7, 8).

type Tier = 0 | 1 | 2
type Lines = [string[], string[], string[]]

const START: Lines = [
  ['Hi! I’ll try my best!', 'Ooh, a game! Let’s play!'],
  ['Let’s see what you’ve got.', 'Ready when you are.'],
  ['No mercy today. Let’s go!', 'Make it interesting.'],
]
const SHE_TAKES: Lines = [
  ['Ooh, I got one!', 'Is that mine now? Yay!'],
  ['Thanks for the free piece.', 'I’ll take that, thank you.'],
  ['Mine now.', 'You left that hanging. Careless.'],
]
const YOU_TAKE: Lines = [
  ['Hey! I needed that!', 'Aww, my poor piece.'],
  ['Lucky shot.', 'Okay, I didn’t see that one.'],
  ['Enjoy it while it lasts.', 'A small loss. I’ll manage.'],
]
const SHE_CHECKS: Lines = [
  ['Check! Did I do it right?', 'Check! Hehe.'],
  ['Check. Where will your king hide?', 'Check. Your move.'],
  ['Check. Running out of squares?', 'Check. Feeling the pressure?'],
]
const YOU_CHECK: Lines = [
  ['Eek! My king!', 'Ahh, check! Okay, okay.'],
  ['Ouch, check. Rude.', 'Check? I’ll be fine.'],
  ['Check. Is that all?', 'Bold. It won’t save you.'],
]
const QUIET: Lines = [
  ['Hmm, I’ll go here!', 'This looks like a good square!', 'I’m thinking really hard!'],
  ['Your move.', 'Let’s see you answer that.', 'I have a plan. Do you?'],
  ['I’ve seen this before.', 'Your position is getting tight.', 'Take your time. It won’t help.'],
]
const TAKEBACK: Lines = [
  ['Oops? That’s okay!', 'A do-over! Sure.'],
  ['Changed your mind? I saw that.', 'Taking it back? Fine.'],
  ['No takebacks in real games, you know.', 'I’ll pretend I didn’t see that.'],
]
const HINT: Lines = [
  ['A hint! Smart.', 'Ooh, what does it say?'],
  ['Asking for help already?', 'A hint? Interesting.'],
  ['Need a hint against me? Fair.', 'Even with hints, it’s my game.'],
]
const YOU_WON: Lines = [['You won! You’re really good!'], ['Well played. I’ll get you next time.'], ['Well played. Rematch?']]
const SHE_WON: Lines = [['I won?! Yay! Good game!'], ['Good game! Want revenge?'], ['GG. Want to try again?']]
const DRAWN: Lines = [['A tie! That was fun.'], ['A draw. Fair enough.'], ['A draw. Fair enough.']]

const tierOf = (level: number): Tier => (level <= 3 ? 0 : level <= 6 ? 1 : 2)
const pick = (lines: Lines, tier: Tier, n: number) => lines[tier][n % lines[tier].length]

interface Talk {
  level: number
  you: Color
  /** The game's moves, in SAN. */
  sans: string[]
  /** Who moved first from the starting position. */
  first: Color
  takebacks: number
  hints: number
  result: '1-0' | '0-1' | '1/2-1/2' | null
  /** Her answer to a draw offer, which says itself. */
  told?: string | null
}

/** What she's saying now: it changes on what's worth a word, and stays put over quiet moves of yours. */
export function useCassieTalk({ level, you, sans, first, takebacks, hints, result, told }: Talk): string {
  const tier = tierOf(level)
  const [said, setSaid] = useState(() => pick(START, tier, sans.length))
  const was = useRef({ plies: sans.length, takebacks, hints, result })
  useEffect(() => {
    const before = was.current
    was.current = { plies: sans.length, takebacks, hints, result }
    const n = sans.length
    if (result && result !== before.result) {
      const won = result !== '1/2-1/2' && (result === '1-0') === (you === 'white')
      return setSaid(pick(result === '1/2-1/2' ? DRAWN : won ? YOU_WON : SHE_WON, tier, 0))
    }
    if (takebacks > before.takebacks) return setSaid(pick(TAKEBACK, tier, takebacks))
    if (hints > before.hints) return setSaid(pick(HINT, tier, hints))
    if (n <= before.plies || n === 0) return
    const san = sans[n - 1]
    // Whose move it was: plies alternate from whoever moved first.
    const mover: Color = (n - 1) % 2 === 0 ? first : first === 'white' ? 'black' : 'white'
    const hers = mover !== you
    if (san.includes('+')) return setSaid(pick(hers ? SHE_CHECKS : YOU_CHECK, tier, n))
    if (san.includes('x')) return setSaid(pick(hers ? SHE_TAKES : YOU_TAKE, tier, n))
    // A quiet move of hers: a word every few of them, so she isn't always talking.
    if (hers && Math.floor(n / 2) % 3 === 0) setSaid(pick(QUIET, tier, n))
  }, [sans, takebacks, hints, result, you, first, tier])
  return told ?? said
}
